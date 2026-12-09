import { estaAbierto, temperatura } from './score'
import type { ConfigScore, Lead } from './tipos'

export type LeadResumen = Lead & { creado_en: Date; primer_contacto_en: Date | null; importado?: boolean }

export function numeros(leads: LeadResumen[], config: ConfigScore, ahora = new Date()) {
  const abiertos = leads.filter((l) => estaAbierto(l.etapa))
  const respuestas = leads.flatMap((l) => (!l.importado && l.primer_contacto_en ? [l.primer_contacto_en.getTime() - l.creado_en.getTime()] : []))
  const ganados = leads.filter((l) => l.etapa === 'ganado').length
  // La base anterior sin tocar no baja la conversión.
  const trabajados = leads.filter((l) => !l.sinUrgencia).length
  return {
    abiertos: abiertos.length,
    calientes: abiertos.filter((l) => temperatura(l, config, ahora) === 'caliente').length,
    vencidas: abiertos.reduce((n, l) => n + l.tareas.filter((t) => t.estado === 'pendiente' && t.vence_en < ahora).length, 0),
    sinTarea: abiertos.filter((l) => !l.tareas.some((t) => t.estado === 'pendiente') && !l.sinUrgencia).length,
    ganados,
    conversion: trabajados ? Math.round((ganados / trabajados) * 100) : 0,
    minutosRespuesta: respuestas.length ? Math.round(respuestas.reduce((a, b) => a + b, 0) / respuestas.length / 60000) : null,
  }
}
