import { CARROCERIAS, COMBUSTIBLES, nombreCarroceria, TRANSMISIONES } from './unidades'

export { CARROCERIAS, COMBUSTIBLES, TRANSMISIONES }

// Lo que busca un lead: todo opcional, pero tiene que pedir algo.
export type FormInteres = {
  carrocerias: string[]
  anio_desde: string
  anio_hasta: string
  puertas: string
  tipo: '' | 'usado' | '0km'
  marca: string
  transmision: string
  combustible: string
}

export const INTERES_VACIO: FormInteres = {
  carrocerias: [], anio_desde: '', anio_hasta: '', puertas: '', tipo: '', marca: '', transmision: '', combustible: '',
}

export type Interes = {
  id: string
  carrocerias: string[] | null
  anio_desde: number | null
  anio_hasta: number | null
  puertas: number | null
  tipo: 'usado' | '0km' | null
  marca: string | null
  transmision: string | null
  combustible: string | null
}

export const estaVacio = (f: FormInteres) => Object.values(f).every((v) => (Array.isArray(v) ? v.length === 0 : v === ''))

const anio = (t: string) => (t.trim() === '' ? null : Number(t))

export function validarInteres(f: FormInteres): string | null {
  if (estaVacio(f)) return 'Elegí al menos una característica.'
  const d = anio(f.anio_desde)
  const h = anio(f.anio_hasta)
  for (const a of [d, h]) {
    if (a !== null && (!Number.isInteger(a) || a < 1980 || a > 2035)) return 'Los años deben estar entre 1980 y 2035.'
  }
  if (d !== null && h !== null && d > h) return 'El año "desde" no puede ser mayor que el "hasta".'
  return null
}

// Lo que se guarda en la base (sin agencia ni lead).
export function filaDeInteres(f: FormInteres) {
  return {
    carrocerias: f.carrocerias.length ? f.carrocerias : null,
    anio_desde: anio(f.anio_desde),
    anio_hasta: anio(f.anio_hasta),
    puertas: f.puertas ? Number(f.puertas) : null,
    tipo: f.tipo || null,
    marca: f.marca.trim() || null,
    transmision: f.transmision || null,
    combustible: f.combustible || null,
  }
}

// "Hatchback · 2016 a 2020 · 5 puertas · Usado": también explica por qué le avisamos.
export function describirInteres(i: Omit<Interes, 'id'>): string {
  const anios = i.anio_desde && i.anio_hasta ? (i.anio_desde === i.anio_hasta ? `${i.anio_desde}` : `${i.anio_desde} a ${i.anio_hasta}`)
    : i.anio_desde ? `desde ${i.anio_desde}` : i.anio_hasta ? `hasta ${i.anio_hasta}` : ''
  return [
    (i.carrocerias ?? []).map(nombreCarroceria).join(' o '), i.marca, anios, i.puertas ? `${i.puertas} puertas` : '',
    i.tipo === '0km' ? '0 km' : i.tipo === 'usado' ? 'Usado' : '', i.transmision, i.combustible,
  ].filter(Boolean).join(' · ')
}
