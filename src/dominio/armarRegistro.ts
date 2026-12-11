import { CREDITOS, MOTIVOS } from '../textos'
import { aplicarRegistro, cambiarEtapa, planDeRegistro, type Cuando, type Detalle, type Entrada, type Estado, type Resultado, type Sub } from './registrar'
import { calcularScore } from './score'
import { ETAPAS, type ConfigScore, type Credito, type Lead, type Senal } from './tipos'

export { MOTIVOS }

export const ESTADOS: [Estado, string][] = [
  ['sinresp', 'Sin respuesta'], ['charla', 'En charla / Cotizando'], ['visita', 'Visita / Test drive'],
  ['cierre', 'Cerrado / Señado'], ['perdido', 'Perdido'],
]
export const NOMBRE_SUB: Record<Sub, string> = { agendada: 'Agendada', vino: 'Ya vino', seno: 'Señó', compro: 'Compró' }
export const DETALLES: [Detalle, string][] = [['precio', 'Pidió precio'], ['presupuesto', 'Dio presupuesto'], ['oferta', 'Hizo una oferta']]
export const CREDITO_SUB: [Credito, string][] = [['porevaluar', 'A evaluar'], ['califica', 'Califica'], ['no', 'No califica']]
export const CUANDO: [Cuando, string][] = [['h3', '3 hs'], ['manana', 'Mañana'], ['d3', '3 días'], ['sem', '1 sem'], ['otra', 'Otra fecha']]
export const MEDIOS = ['WhatsApp', 'Llamada', 'En persona', 'Email']

export type FormRegistro = {
  estado: Estado | null
  sub: Sub | null
  detalles: Detalle[]
  usado: boolean
  conCredito: boolean
  creditoTocado: boolean
  subCredito: Credito
  motivo: string
  cuando: Cuando
  fecha: string
  via: string
  nota: string
  autoVendido: string
}

export function alas10(dias: number) {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  d.setHours(10, 0, 0, 0)
  return d
}
export const paraInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)

export function registroInicial(lead: Pick<Lead, 'credito' | 'senales'>): FormRegistro {
  return {
    estado: null, sub: null, detalles: [], usado: lead.senales.includes('usado'),
    conCredito: lead.credito !== null && lead.credito !== 'noneeds', creditoTocado: false,
    subCredito: lead.credito === 'no' ? 'no' : lead.credito === 'porevaluar' || !lead.credito ? 'porevaluar' : 'califica',
    motivo: '', cuando: 'manana', fecha: paraInput(alas10(1)), via: 'WhatsApp', nota: '', autoVendido: '',
  }
}

export const entradaDe = (f: FormRegistro): Entrada => ({
  estado: f.estado ?? 'charla', sub: f.sub, detalles: f.detalles, usado: f.usado, conCredito: f.conCredito, motivo: f.motivo,
})

// Al elegir un estado se propone cuándo seguir según ese estado.
export function conEstado(f: FormRegistro, estado: Estado, sub: Sub | null = null): FormRegistro {
  const p = planDeRegistro({ ...entradaDe(f), estado, sub })
  return { ...f, estado, sub, cuando: p.cuando, fecha: p.cuando === 'otra' ? paraInput(alas10(1)) : f.fecha }
}

export function puntaje(lead: Lead, f: FormRegistro, config: ConfigScore) {
  const antes = calcularScore(lead, config).score
  const marcas = f.estado ? planDeRegistro(entradaDe(f)).marcas : []
  return { antes, despues: marcas.length ? calcularScore(aplicarRegistro(lead, marcas), config).score : antes }
}

const nombreEtapa = (e: string) => ETAPAS.find(([k]) => k === e)![1]

function etiquetaEstado(e: Entrada) {
  if (e.estado === 'perdido') return `Perdido: ${e.motivo}`
  if (e.sub) return { agendada: 'Visita agendada', vino: 'Ya vino a la visita', seno: 'Señó', compro: 'Compró' }[e.sub]
  return ESTADOS.find(([k]) => k === e.estado)![1]
}

// Convierte lo elegido en la hoja en lo que recibe la base (sin lead_id ni tarea_hecha: los pone quien llama).
export function armarRegistro(lead: Lead, f: FormRegistro, config: ConfigScore, nombreCliente: string, ahora = new Date()):
  { error: string } | { payload: Record<string, unknown>; resultado: Resultado | null; confirmar: string | null; antes: number; despues: number } {
  if (!f.estado) return { error: 'Tocá qué pasó' }
  const entrada = entradaDe(f)
  const plan = planDeRegistro(entrada)
  if (!plan.completo) return { error: f.estado === 'perdido' ? 'Elegí el motivo' : 'Elegí una de las dos opciones' }

  const cierra = plan.resultado === 'ganado' || plan.resultado === 'perdido'
  let proxima: Date | null = null
  if (!cierra && f.cuando !== 'ninguna') {
    if (f.cuando === 'h3') proxima = new Date(ahora.getTime() + 3 * 3600e3)
    else if (f.cuando === 'otra') proxima = f.fecha ? new Date(f.fecha) : null
    else proxima = alas10(f.cuando === 'manana' ? 1 : f.cuando === 'd3' ? 3 : 7)
    if (!proxima) return { error: 'Elegí la fecha del próximo contacto' }
  }

  const registrado = plan.marcas.length ? aplicarRegistro(lead, plan.marcas, ahora) : lead
  const nuevo = plan.resultado ? cambiarEtapa(registrado, plan.resultado) : registrado
  const senales: Senal[] = [...nuevo.senales]
  for (const s of lead.senales) senales.splice(senales.indexOf(s), 1)

  let credito: Credito | null = lead.credito
  if (f.creditoTocado) {
    credito = !f.conCredito ? null
      : f.subCredito === 'califica' && (lead.credito === 'financiera' || lead.credito === 'propio') ? lead.credito : f.subCredito
  }
  const frases = [
    etiquetaEstado(entrada),
    ...f.detalles.map((d) => DETALLES.find(([k]) => k === d)![1]),
    f.usado && !lead.senales.includes('usado') ? 'Quiere dejar un usado' : '',
    f.conCredito && f.creditoTocado ? `Crédito: ${CREDITO_SUB.find(([k]) => k === f.subCredito)![1]}` : '',
    f.nota.trim(),
  ]
  const { antes, despues } = puntaje(lead, f, config)

  return {
    payload: {
      via: f.via,
      resultado: !plan.marcas.length ? 'Solo nota' : plan.marcas.includes('noresp') ? 'Sin respuesta' : 'Contactó',
      nota: frases.filter(Boolean).join('. '),
      motivo_perdida: plan.resultado === 'perdido' ? f.motivo : null,
      senales,
      etapa: nuevo.etapa,
      cambio_etapa: `${nombreEtapa(lead.etapa)} → ${nombreEtapa(nuevo.etapa)}`,
      credito,
      credito_nombre: CREDITOS.find(([k]) => k === credito)?.[1] ?? null,
      proxima_tipo: plan.tarea ?? 'Llamar',
      proxima_vence: proxima?.toISOString() ?? null,
      auto_vendido: plan.resultado === 'ganado' && f.autoVendido ? f.autoVendido : null,
    },
    resultado: plan.resultado,
    confirmar: plan.resultado === 'ganado' ? `¿Confirmás la venta a ${nombreCliente}?`
      : plan.resultado === 'perdido' ? `¿Cerrar a ${nombreCliente} como perdido?` : null,
    antes,
    despues,
  }
}
