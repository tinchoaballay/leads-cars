export type TipoUnidad = 'usado' | '0km'
export type EstadoUnidad = 'disponible' | 'reservada' | 'vendida'

export const TIPOS: [TipoUnidad, string][] = [['usado', 'Usado'], ['0km', '0 km']]
export const ESTADOS_UNIDAD: [EstadoUnidad, string][] = [['disponible', 'Disponible'], ['reservada', 'Reservada'], ['vendida', 'Vendida']]

// Paleta fija: cada marca le pone su propio nombre al color, así que se elige entre estos.
export const COLORES: [string, string, string][] = [
  ['blanco', 'Blanco', '#f5f5f2'], ['negro', 'Negro', '#15161a'], ['gris', 'Gris', '#868b94'],
  ['plata', 'Plata', '#c3c8cf'], ['rojo', 'Rojo', '#c8372d'], ['azul', 'Azul', '#2457c5'],
  ['verde', 'Verde', '#1f7a4d'], ['amarillo', 'Amarillo', '#e8b923'], ['naranja', 'Naranja', '#e8761f'],
  ['bordo', 'Bordó', '#6d1f2b'], ['beige', 'Beige', '#d9c7a3'], ['otro', 'Otro', '#9d8cc7'],
]
export const COMBUSTIBLES = ['Nafta', 'Diésel', 'GNC', 'Híbrido', 'Eléctrico']
export const TRANSMISIONES = ['Manual', 'Automática']
export const MARCAS = ['Chevrolet', 'Citroën', 'Fiat', 'Ford', 'Honda', 'Hyundai', 'Jeep', 'Nissan', 'Peugeot', 'Renault', 'Toyota', 'Volkswagen']
export const MAX_FOTOS = 12

// Carrocería: la categoría principal. Puertas: dato aparte (sirve sobre todo para hatchback de 3 o 5).
export const CARROCERIAS: [string, string][] = [
  ['hatchback', 'Hatchback'], ['sedan', 'Sedán'], ['suv', 'SUV'], ['pickup', 'Pickup'],
  ['utilitario', 'Utilitario'], ['monovolumen', 'Monovolumen'], ['coupe', 'Coupé'], ['cabrio', 'Cabrio'],
]
export const PUERTAS = [2, 3, 4, 5]
export const nombreCarroceria = (k: string | null) => CARROCERIAS.find(([c]) => c === k)?.[1] ?? ''
// "Hatchback 5 puertas", "SUV", o vacío si no hay categoría.
export const categoriaUnidad = (carroceria: string | null, puertas: number | null) =>
  [nombreCarroceria(carroceria), puertas ? `${puertas} puertas` : ''].filter(Boolean).join(' ')

export type FormUnidad = {
  tipo: TipoUnidad
  marca: string
  modelo: string
  version: string
  anio: string
  km: string
  carroceria: string
  puertas: string
  color: string
  combustible: string
  transmision: string
  precio: string
  moneda: 'USD' | 'ARS'
  descripcion: string
  estado: EstadoUnidad
  publicada: boolean
}

export const FORM_VACIO: FormUnidad = {
  tipo: 'usado', marca: '', modelo: '', version: '', anio: '', km: '', carroceria: '', puertas: '', color: '', combustible: '',
  transmision: '', precio: '', moneda: 'USD', descripcion: '', estado: 'disponible', publicada: false,
}

// "15.000" o "15000,50" → 15000 / 15000.5. Vacío o inválido → null.
export function leerNumero(texto: string): number | null {
  const limpio = texto.trim().replace(/\./g, '').replace(',', '.')
  if (limpio === '') return null
  const n = Number(limpio)
  return Number.isFinite(n) ? n : null
}

export function validarUnidad(f: FormUnidad): string | null {
  if (!f.marca.trim()) return 'Falta la marca'
  if (!f.modelo.trim()) return 'Falta el modelo'
  if (!f.version.trim()) return 'Falta la versión'
  const anio = leerNumero(f.anio)
  if (anio === null || !Number.isInteger(anio) || anio < 1980 || anio > 2035) return 'El año debe estar entre 1980 y 2035'
  if (f.tipo === 'usado') {
    const km = leerNumero(f.km)
    if (km === null || !Number.isInteger(km) || km < 0) return 'Falta el kilometraje'
  }
  if (!f.carroceria) return 'Elegí la carrocería'
  if (!f.color) return 'Elegí el color'
  if (f.precio.trim() !== '') {
    const precio = leerNumero(f.precio)
    if (precio === null || precio < 0) return 'El precio no es válido'
  }
  return null
}

// Lo que se guarda en la base (sin agencia ni id).
export function filaDeForm(f: FormUnidad) {
  return {
    tipo: f.tipo,
    marca: f.marca.trim(),
    modelo: f.modelo.trim(),
    version: f.version.trim(),
    anio: leerNumero(f.anio),
    km: f.tipo === 'usado' ? leerNumero(f.km) : null,
    carroceria: f.carroceria,
    puertas: f.puertas ? Number(f.puertas) : null,
    color: f.color,
    combustible: f.combustible || null,
    transmision: f.transmision || null,
    precio: leerNumero(f.precio),
    moneda: f.moneda,
    descripcion: f.descripcion.trim() || null,
    estado: f.estado,
    publicada: f.publicada,
  }
}

export const tituloUnidad = (u: { marca: string; modelo: string; version: string; anio: number }) =>
  `${u.marca} ${u.modelo} ${u.version} ${u.anio}`

export function formatearPrecio(precio: number | null, moneda: string): string {
  if (precio === null) return 'Consultar'
  const n = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(precio)
  return moneda === 'USD' ? `USD ${n}` : `$ ${n}`
}

export function formatearKm(tipo: string, km: number | null): string {
  if (tipo === '0km') return '0 km'
  return km === null ? '' : `${new Intl.NumberFormat('es-AR').format(km)} km`
}

// Un auto del lead, con o sin unidad de stock vinculada.
export type AutoLead = { marca: string; modelo: string; anio: string; unidad_id: string | null; unidad_texto: string }
export const AUTO_LEAD_VACIO: AutoLead = { marca: '', modelo: '', anio: '', unidad_id: null, unidad_texto: '' }

// Al elegir una unidad del stock se completan marca, modelo (con versión) y año.
export function autoDeUnidad(u: { id: string; marca: string; modelo: string; version: string; anio: number }): AutoLead {
  return { marca: u.marca, modelo: `${u.modelo} ${u.version}`.trim(), anio: String(u.anio), unidad_id: u.id, unidad_texto: tituloUnidad(u) }
}

// Días que lleva una unidad en stock: desde que se cargó hasta hoy, o hasta que se vendió.
export function diasEnStock(creada: string, vendida: string | null, hoy: Date = new Date()): number {
  const fin = vendida ? new Date(vendida) : hoy
  return Math.max(0, Math.floor((fin.getTime() - new Date(creada).getTime()) / 86400000))
}
