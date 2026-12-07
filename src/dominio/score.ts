import type { ConfigScore, Etapa, Lead, Senal, Temperatura } from './tipos'

const DIA = 24 * 3600e3
export const estaAbierto = (etapa: Etapa) => etapa !== 'ganado' && etapa !== 'perdido'

export function calcularScore(lead: Lead, config: ConfigScore, ahora = new Date()) {
  if (lead.senales.includes('yacompro')) return { score: 0, base: 0, bajaPorInactividad: 0 }

  const base = 10 + lead.senales.reduce((total, s) => total + (config.puntos[s] ?? 0), 0)
  // Los leads cerrados no bajan por inactividad.
  const diasDeMas = estaAbierto(lead.etapa)
    ? Math.max(0, Math.floor((ahora.getTime() - lead.ultima_interaccion.getTime()) / DIA) - config.dias_sin_contacto_antes_de_bajar)
    : 0
  const bajaPorInactividad = Math.min(config.maximo_que_puede_bajar, diasDeMas * config.puntos_que_baja_por_dia)
  return { score: Math.max(0, Math.min(100, base - bajaPorInactividad)), base, bajaPorInactividad }
}

export function temperatura(lead: Lead, config: ConfigScore, ahora = new Date()): Temperatura {
  if (lead.temperatura_manual) return lead.temperatura_manual
  const { score } = calcularScore(lead, config, ahora)
  return score >= config.umbral_caliente ? 'caliente' : score >= config.umbral_tibio ? 'tibio' : 'frio'
}

// Cada señal cuenta una sola vez, salvo "sin respuesta", que cuenta hasta 3.
export function agregarSenal(senales: Senal[], nueva: Senal): Senal[] {
  const veces = senales.filter((s) => s === nueva).length
  return veces >= (nueva === 'sinresp' ? 3 : 1) ? senales : [...senales, nueva]
}
