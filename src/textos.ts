import type { Credito, Senal, Temperatura } from './dominio/tipos'

export const TEMPERATURA: Record<Temperatura, string> = { frio: 'Frío', tibio: 'Tibio', caliente: 'Caliente' }
export const CREDITOS: [Credito, string][] = [
  ['noneeds', 'No necesita'], ['porevaluar', 'Por evaluar'], ['califica', 'Parece calificar'], ['financiera', 'Parece calificar · financiera'],
  ['propio', 'Parece calificar · crédito propio'], ['no', 'No califica'],
]
export const MOTIVOS = ['Precio', 'Compró en otro lado', 'Sin financiación', 'No responde', 'Ya compró', 'Otro']
export const SENALES: Record<Senal, string> = {
  contacto: 'Contacto efectivo (respondió)', precio: 'Pidió precio o cotización', financ: 'Preguntó por financiación',
  presupuesto: 'Compartió presupuesto', usado: 'Quiere entregar un usado', agendo: 'Agendó visita o test drive',
  visita: 'Hizo la visita o test drive', oferta: 'Hizo una oferta', sinresp: 'Intento sin respuesta',
  pospuso: 'Pospuso la decisión', descarto: 'Descartó el vehículo', yacompro: 'Dice que ya compró (score en 0)',
}
export const fechaHora = (d: Date) =>
  d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
