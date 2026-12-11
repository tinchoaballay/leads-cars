import { calcularScore, estaAbierto, temperatura } from './score'
import type { ConfigScore, Lead } from './tipos'

export type Motivo = 'vencida' | 'credito' | 'caliente' | 'hoy' | 'sin_tarea'

// El orden de esta lista es la prioridad.
const PRIORIDAD: Motivo[] = ['vencida', 'credito', 'caliente', 'hoy', 'sin_tarea']

export const proximaTarea = (lead: Lead) =>
  lead.tareas
    .filter((t) => t.estado === 'pendiente')
    .sort((a, b) => a.vence_en.getTime() - b.vence_en.getTime())[0]

function motivo(lead: Lead, config: ConfigScore, ahora: Date): Motivo | null {
  const tarea = proximaTarea(lead)
  if (tarea && tarea.vence_en < ahora) return 'vencida'

  const califica = lead.credito === 'califica' || lead.credito === 'financiera' || lead.credito === 'propio'
  if (califica && !lead.senales.includes('agendo') && ['nuevo', 'contactado', 'calificado'].includes(lead.etapa)) return 'credito'

  const horasSinContacto = (ahora.getTime() - lead.ultima_interaccion.getTime()) / 3600e3
  if (temperatura(lead, config, ahora) === 'caliente' && horasSinContacto > 48) return 'caliente'
  if (tarea && tarea.vence_en.toDateString() === ahora.toDateString()) return 'hoy'
  return tarea || lead.sinUrgencia ? null : 'sin_tarea'
}

export function paraHoy<T extends Lead>(leads: T[], config: ConfigScore, ahora = new Date()) {
  return leads
    .filter((l) => estaAbierto(l.etapa))
    .flatMap((lead) => {
      const m = motivo(lead, config, ahora)
      return m ? [{ lead, motivo: m }] : []
    })
    .sort(
      (a, b) =>
        PRIORIDAD.indexOf(a.motivo) - PRIORIDAD.indexOf(b.motivo) ||
        (a.motivo === 'vencida'
          ? proximaTarea(a.lead).vence_en.getTime() - proximaTarea(b.lead).vence_en.getTime()
          : calcularScore(b.lead, config, ahora).score - calcularScore(a.lead, config, ahora).score),
    )
}
