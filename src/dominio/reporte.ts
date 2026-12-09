import { estaAbierto } from './score'
import type { Etapa } from './tipos'

export const PERIODOS = [
  ['hoy', 'Hoy'], ['semana', 'Esta semana'], ['quincena', 'Esta quincena'], ['mes', 'Este mes'],
  ['mes_pasado', 'Mes pasado'], ['anio', 'Este año'], ['fechas', 'Elegir fechas'],
] as const
export type Periodo = Exclude<(typeof PERIODOS)[number][0], 'fechas'>

// "desde" incluido, "hasta" excluido (el primer instante que ya no entra).
export type Rango = { desde: Date; hasta: Date }

export function rango(periodo: Periodo, ahora = new Date()): Rango {
  const a = ahora.getFullYear()
  const m = ahora.getMonth()
  const d = ahora.getDate()
  const manana = new Date(a, m, d + 1)
  if (periodo === 'hoy') return { desde: new Date(a, m, d), hasta: manana }
  // La semana arranca el lunes.
  if (periodo === 'semana') return { desde: new Date(a, m, d - ((ahora.getDay() + 6) % 7)), hasta: manana }
  if (periodo === 'quincena') return { desde: new Date(a, m, d <= 15 ? 1 : 16), hasta: manana }
  if (periodo === 'mes') return { desde: new Date(a, m, 1), hasta: manana }
  if (periodo === 'mes_pasado') return { desde: new Date(a, m - 1, 1), hasta: new Date(a, m, 1) }
  return { desde: new Date(a, 0, 1), hasta: manana }
}

export type LeadReporte = {
  id: string
  cliente: string
  telefono: string
  auto: string
  origen: string
  vendedorId: string | null
  etapa: Etapa
  motivoPerdida: string | null
  creado_en: Date
  cerrado_en: Date | null
  primer_contacto_en: Date | null
  tareasPendientes: Date[]
  importado?: boolean
}
export type Contacto = { lead_id: string; por: string | null; creada_en: Date }
export type Persona = { id: string; nombre: string; rol: string }

export function armarReporte(leads: LeadReporte[], contactos: Contacto[], equipo: Persona[], r: Rango, ahora = new Date()) {
  const entra = (f: Date | null) => f !== null && f >= r.desde && f < r.hasta
  const delPeriodo = contactos.filter((c) => entra(c.creada_en))
  const conContacto = new Set(delPeriodo.map((c) => c.lead_id))
  const ingreso = (l: LeadReporte) => !l.importado && entra(l.creado_en)
  const nuevos = leads.filter(ingreso)
  const cerradosComo = (etapa: Etapa) => leads.filter((l) => l.etapa === etapa && entra(l.cerrado_en))
  const ventas = cerradosComo('ganado')
  const perdidos = cerradosComo('perdido')
  const respuestas = nuevos.flatMap((l) => (l.primer_contacto_en ? [l.primer_contacto_en.getTime() - l.creado_en.getTime()] : []))

  const ids = [...new Set([...equipo.map((p) => p.id), ...leads.map((l) => l.vendedorId)])]
  const vendedores = ids
    .map((id) => {
      const persona = equipo.find((p) => p.id === id)
      return {
        nombre: id === null ? 'Sin asignar' : (persona?.nombre ?? '—'),
        esVendedor: persona?.rol === 'vendedor',
        recibidos: nuevos.filter((l) => l.vendedorId === id).length,
        contactos: delPeriodo.filter((c) => c.por === id).length,
        ventas: ventas.filter((l) => l.vendedorId === id).length,
        vencidas: leads
          .filter((l) => l.vendedorId === id && estaAbierto(l.etapa))
          .reduce((n, l) => n + l.tareasPendientes.filter((t) => t < ahora).length, 0),
      }
    })
    // El gerente o "sin asignar" aparecen solo si tienen algo para mostrar.
    .filter((v) => v.esVendedor || v.recibidos + v.contactos + v.ventas + v.vencidas > 0)

  const motivos = [...new Set(perdidos.map((l) => l.motivoPerdida ?? 'Sin motivo'))]
    .map((m) => [m, perdidos.filter((l) => (l.motivoPerdida ?? 'Sin motivo') === m).length] as const)
  const origenes = [...new Set(nuevos.map((l) => l.origen))]
    .map((o) => [o, nuevos.filter((l) => l.origen === o).length] as const)

  return {
    nuevos: nuevos.length,
    ventas: ventas.length,
    perdidos: perdidos.length,
    contactos: delPeriodo.length,
    // Ventas del período sobre leads nuevos del período. Sin leads nuevos no se calcula.
    conversion: nuevos.length ? Math.round((ventas.length / nuevos.length) * 100) : null,
    minutosRespuesta: respuestas.length ? Math.round(respuestas.reduce((a, b) => a + b, 0) / respuestas.length / 60000) : null,
    vendedores,
    motivos,
    origenes,
    // Todo lead que tuvo movimiento en el período.
    detalle: leads.filter((l) => ingreso(l) || entra(l.cerrado_en) || conContacto.has(l.id)),
  }
}
