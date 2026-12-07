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
