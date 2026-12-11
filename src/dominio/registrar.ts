import { agregarSenal, estaAbierto } from './score'
import type { Etapa, Lead, Senal, TipoTarea } from './tipos'

// Lo que se toca en la hoja "Registrar qué pasó".
export type Marca = Exclude<Senal, 'sinresp'> | 'noresp'

export function tipoDeTarea(marcas: Marca[]): TipoTarea {
  if (marcas.includes('agendo')) return 'Visita / test drive'
  if (marcas.includes('precio')) return 'Enviar cotización'
  if (marcas.includes('noresp') || marcas.includes('pospuso')) return 'Volver a contactar'
  return 'Llamar'
}

// Calcula cómo queda el lead después de registrar. No modifica el original ni guarda nada.
export function aplicarRegistro(lead: Lead, marcas: Marca[], ahora = new Date()) {
  const sinRespuesta = marcas.includes('noresp')
  let senales = agregarSenal(lead.senales, sinRespuesta ? 'sinresp' : 'contacto')
  for (const m of marcas) {
    if (m !== 'noresp' && m !== 'contacto') senales = agregarSenal(senales, m)
  }

  let etapa: Etapa = lead.etapa
  if (estaAbierto(etapa)) {
    if (marcas.includes('agendo')) etapa = 'visita'
    else if (marcas.includes('oferta') && ['nuevo', 'contactado', 'calificado', 'visita', 'cotizacion'].includes(etapa)) etapa = 'negociacion'
    else if (etapa === 'nuevo' && !sinRespuesta) etapa = 'contactado'
  }

  return { ...lead, senales, etapa, ultima_interaccion: ahora }
}

// Al pasar a ganado o perdido se cancelan las tareas pendientes.
export function cambiarEtapa(lead: Lead, etapa: Etapa): Lead {
  if (lead.etapa === etapa) return lead
  return {
    ...lead,
    etapa,
    senales: etapa === 'visita' ? agregarSenal(lead.senales, 'agendo') : lead.senales,
    tareas: estaAbierto(etapa)
      ? lead.tareas
      : lead.tareas.map((t) => (t.estado === 'pendiente' ? { ...t, estado: 'cancelada' as const } : t)),
  }
}

// ---------- Hoja "Registrar" simplificada: 5 estados, cada uno activa señales que ya existen ----------

export type Estado = 'sinresp' | 'charla' | 'visita' | 'cierre' | 'perdido'
export type Sub = 'agendada' | 'vino' | 'seno' | 'compro'
export type Detalle = 'precio' | 'presupuesto' | 'oferta'
export type Cuando = 'h3' | 'manana' | 'd3' | 'sem' | 'otra' | 'ninguna'
export type Resultado = 'reservado' | 'ganado' | 'perdido'

export type Entrada = {
  estado: Estado
  sub: Sub | null
  detalles: Detalle[]
  usado: boolean
  conCredito: boolean
  motivo: string
}

export const SUBS: Partial<Record<Estado, Sub[]>> = { visita: ['agendada', 'vino'], cierre: ['seno', 'compro'] }

export function planDeRegistro(e: Entrada): {
  marcas: Marca[]
  resultado: Resultado | null
  tarea: TipoTarea | null
  cuando: Cuando
  completo: boolean
} {
  const extras: Marca[] = [...e.detalles, ...(e.usado ? ['usado' as const] : []), ...(e.conCredito ? ['financ' as const] : [])]
  const unicas = (m: Marca[]) => [...new Set(m)]
  const falta = { marcas: [], resultado: null, tarea: null, cuando: 'manana' as Cuando, completo: false }
  const detalle = e.detalles.includes('precio') ? 'Enviar cotización' : 'Llamar'

  if (e.estado === 'sinresp') {
    return { marcas: ['noresp'], resultado: null, tarea: 'Volver a contactar', cuando: 'manana', completo: true }
  }
  if (e.estado === 'charla') {
    return { marcas: unicas(['contacto', ...extras]), resultado: null, tarea: detalle, cuando: 'manana', completo: true }
  }
  if (e.estado === 'visita') {
    if (e.sub === 'agendada') {
      return { marcas: unicas(['contacto', 'agendo', ...extras]), resultado: null, tarea: 'Visita / test drive', cuando: 'otra', completo: true }
    }
    if (e.sub === 'vino') {
      return { marcas: unicas(['contacto', 'agendo', 'visita', ...extras]), resultado: null, tarea: detalle, cuando: 'manana', completo: true }
    }
    return falta
  }
  if (e.estado === 'cierre') {
    if (e.sub === 'seno') {
      return { marcas: unicas(['contacto', ...extras]), resultado: 'reservado', tarea: 'Pedir documentación', cuando: 'd3', completo: true }
    }
    if (e.sub === 'compro') {
      return { marcas: [], resultado: 'ganado', tarea: null, cuando: 'ninguna', completo: true }
    }
    return falta
  }
  // Perdido: pide el motivo; "Ya compró" deja el score en 0.
  return {
    marcas: e.motivo === 'Ya compró' ? ['yacompro'] : [],
    resultado: 'perdido',
    tarea: null,
    cuando: 'ninguna',
    completo: e.motivo !== '',
  }
}
