// Mismas claves que la base de datos y el prototipo.
export const ETAPAS = [
  ['nuevo', 'Nuevo'],
  ['contactado', 'Contactado'],
  ['calificado', 'Calificado'],
  ['visita', 'Visita agendada'],
  ['cotizacion', 'Cotización enviada'],
  ['negociacion', 'Negociación'],
  ['reservado', 'Reservado'],
  ['ganado', 'Ganado'],
  ['perdido', 'Perdido'],
] as const

export type Etapa = (typeof ETAPAS)[number][0]
export type Temperatura = 'frio' | 'tibio' | 'caliente'
export type Credito = 'noneeds' | 'porevaluar' | 'califica' | 'financiera' | 'propio' | 'no'
export type Senal =
  | 'contacto' | 'precio' | 'financ' | 'presupuesto' | 'usado' | 'agendo'
  | 'visita' | 'oferta' | 'sinresp' | 'pospuso' | 'descarto' | 'yacompro'
export type TipoTarea = 'Llamar' | 'Enviar cotización' | 'Visita / test drive' | 'Volver a contactar' | (string & {})

// Igual que la fila de la tabla config_score.
export type ConfigScore = {
  puntos: Record<Senal, number>
  dias_sin_contacto_antes_de_bajar: number
  puntos_que_baja_por_dia: number
  maximo_que_puede_bajar: number
  umbral_tibio: number
  umbral_caliente: number
}

export const CONFIG_INICIAL: ConfigScore = {
  puntos: {
    contacto: 10, precio: 10, financ: 10, presupuesto: 10, usado: 5, agendo: 15,
    visita: 20, oferta: 15, sinresp: -5, pospuso: -10, descarto: -20, yacompro: 0,
  },
  dias_sin_contacto_antes_de_bajar: 3,
  puntos_que_baja_por_dia: 2,
  maximo_que_puede_bajar: 40,
  umbral_tibio: 31,
  umbral_caliente: 66,
}

export type Tarea = { id: string; tipo: TipoTarea; vence_en: Date; estado: 'pendiente' | 'completada' | 'cancelada' }

export type Lead = {
  etapa: Etapa
  credito: Credito | null
  temperatura_manual: Temperatura | null
  ultima_interaccion: Date
  senales: Senal[]
  tareas: Tarea[]
  // Importado de la base anterior y todavía sin contactar: no apura a nadie.
  sinUrgencia?: boolean
}
