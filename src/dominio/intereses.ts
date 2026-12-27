import { CARROCERIAS, CATEGORIAS_MOTO, COMBUSTIBLES, nombreCarroceria, TRANSMISIONES, type TipoVehiculo } from './unidades'

export { CARROCERIAS, CATEGORIAS_MOTO, COMBUSTIBLES, TRANSMISIONES }

// Lo que busca un lead: todo opcional, pero tiene que pedir algo.
export type FormInteres = {
  tipo_vehiculo: TipoVehiculo
  carrocerias: string[]
  anio_desde: string
  anio_hasta: string
  puertas: string
  cilindrada_desde: string
  cilindrada_hasta: string
  tipo: '' | 'usado' | '0km'
  marca: string
  transmision: string
  combustible: string
}

export const INTERES_VACIO: FormInteres = {
  tipo_vehiculo: 'auto', carrocerias: [], anio_desde: '', anio_hasta: '', puertas: '', cilindrada_desde: '', cilindrada_hasta: '',
  tipo: '', marca: '', transmision: '', combustible: '',
}

export type Interes = {
  id: string
  tipo_vehiculo: TipoVehiculo
  carrocerias: string[] | null
  anio_desde: number | null
  anio_hasta: number | null
  puertas: number | null
  cilindrada_desde: number | null
  cilindrada_hasta: number | null
  tipo: 'usado' | '0km' | null
  marca: string | null
  transmision: string | null
  combustible: string | null
}

// El tipo de vehículo solo no alcanza: tiene que pedir alguna característica más.
export const estaVacio = (f: FormInteres) =>
  Object.entries(f).every(([k, v]) => k === 'tipo_vehiculo' || (Array.isArray(v) ? v.length === 0 : v === ''))

const anio = (t: string) => (t.trim() === '' ? null : Number(t))
const cc = anio

export function validarInteres(f: FormInteres): string | null {
  if (estaVacio(f)) return 'Elegí al menos una característica.'
  const d = anio(f.anio_desde)
  const h = anio(f.anio_hasta)
  for (const a of [d, h]) {
    if (a !== null && (!Number.isInteger(a) || a < 1980 || a > 2035)) return 'Los años deben estar entre 1980 y 2035.'
  }
  if (d !== null && h !== null && d > h) return 'El año "desde" no puede ser mayor que el "hasta".'
  const cd = cc(f.cilindrada_desde)
  const ch = cc(f.cilindrada_hasta)
  for (const c of [cd, ch]) {
    if (c !== null && (!Number.isInteger(c) || c < 20 || c > 3000)) return 'La cilindrada debe estar entre 20 y 3000 cc.'
  }
  if (cd !== null && ch !== null && cd > ch) return 'La cilindrada "desde" no puede ser mayor que la "hasta".'
  return null
}

// Lo que se guarda en la base (sin agencia ni lead).
export function filaDeInteres(f: FormInteres) {
  const moto = f.tipo_vehiculo === 'moto'
  return {
    tipo_vehiculo: f.tipo_vehiculo,
    carrocerias: f.carrocerias.length ? f.carrocerias : null,
    anio_desde: anio(f.anio_desde),
    anio_hasta: anio(f.anio_hasta),
    puertas: !moto && f.puertas ? Number(f.puertas) : null,
    cilindrada_desde: moto ? cc(f.cilindrada_desde) : null,
    cilindrada_hasta: moto ? cc(f.cilindrada_hasta) : null,
    tipo: f.tipo || null,
    marca: f.marca.trim() || null,
    transmision: f.transmision || null,
    combustible: f.combustible || null,
  }
}

// "Hatchback · 2016 a 2020 · 5 puertas · Usado": también explica por qué le avisamos.
export function describirInteres(i: Omit<Interes, 'id' | 'tipo_vehiculo' | 'cilindrada_desde' | 'cilindrada_hasta'> & Partial<Pick<Interes, 'tipo_vehiculo' | 'cilindrada_desde' | 'cilindrada_hasta'>>): string {
  const anios = i.anio_desde && i.anio_hasta ? (i.anio_desde === i.anio_hasta ? `${i.anio_desde}` : `${i.anio_desde} a ${i.anio_hasta}`)
    : i.anio_desde ? `desde ${i.anio_desde}` : i.anio_hasta ? `hasta ${i.anio_hasta}` : ''
  const d = i.cilindrada_desde ?? null
  const h = i.cilindrada_hasta ?? null
  const cilindrada = d && h ? (d === h ? `${d} cc` : `${d} a ${h} cc`) : d ? `desde ${d} cc` : h ? `hasta ${h} cc` : ''
  return [
    i.tipo_vehiculo === 'moto' ? 'Moto' : '',
    (i.carrocerias ?? []).map(nombreCarroceria).join(' o '), i.marca, anios, cilindrada, i.puertas ? `${i.puertas} puertas` : '',
    i.tipo === '0km' ? '0 km' : i.tipo === 'usado' ? 'Usado' : '', i.transmision, i.combustible,
  ].filter(Boolean).join(' · ')
}
