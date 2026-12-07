
import Papa from 'papaparse'

export const CAMPOS_CSV = [
  'nombre',
  'telefono',
  'marca',
  'modelo',
  'anio',
  'origen',
  'presupuesto',
  'forma_pago',
  'email',
  'usado',
  'nota',
] as const

export type CampoCSV = (typeof CAMPOS_CSV)[number]

export type ResultadoCSV = {
  encabezados: string[]
  filas: string[][]
  sugerencias: Partial<Record<CampoCSV, number>>
  errores: string[]
}

const ALIAS: Record<CampoCSV, string[]> = {
  nombre: ['nombre', 'cliente', 'contacto', 'nombre completo'],
  telefono: ['telefono', 'celular', 'whatsapp', 'movil', 'telefono contacto', 'numero'],
  marca: ['marca', 'fabricante'],
  modelo: ['modelo', 'vehiculo', 'auto'],
  anio: ['anio', 'ano', 'año modelo', 'modelo año'],
  origen: ['origen', 'procedencia', 'fuente', 'canal'],
  presupuesto: ['presupuesto', 'precio estimado', 'monto'],
  forma_pago: ['forma de pago', 'forma pago', 'pago'],
  email: ['email', 'correo', 'correo electronico'],
  usado: ['usado', 'tiene usado', 'entrega usado'],
  nota: ['nota', 'notas', 'observaciones', 'comentario'],
}

function normalizarEncabezado(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function leerCSV(texto: string): ResultadoCSV {
  const errores: string[] = []

  const resultado = Papa.parse<string[]>(texto, {
    header: false,
    skipEmptyLines: 'greedy',
    delimiter: '',
  })

  if (resultado.errors.length > 0) {
    errores.push(...resultado.errors.map((e) => e.message))
  }

  const datos = resultado.data

  if (datos.length < 2) {
    return {
      encabezados: datos[0] ?? [],
      filas: [],
      sugerencias: {},
      errores: [...errores, 'El archivo no contiene filas para importar.'],
    }
  }

  const encabezados = datos[0].map((v) => v.trim())

  if (encabezados.every((v) => !v)) {
    return {
      encabezados: [],
      filas: [],
      sugerencias: {},
      errores: [...errores, 'No se encontraron encabezados en el archivo.'],
    }
  }

  const sugerencias: Partial<Record<CampoCSV, number>> = {}

  CAMPOS_CSV.forEach((campo) => {
    const indice = encabezados.findIndex((encabezado) => {
      const normalizado = normalizarEncabezado(encabezado)
      return ALIAS[campo].some(
        (alias) => normalizarEncabezado(alias) === normalizado,
      )
    })

    if (indice !== -1) {
      sugerencias[campo] = indice
    }
  })

  const filas = datos
    .slice(1)
    .filter((fila) => fila.some((valor) => valor.trim() !== ''))
    .map((fila) =>
      encabezados.map((_, indice) => (fila[indice] ?? '').trim()),
    )

  if (sugerencias.nombre === undefined) {
    errores.push('No pudimos identificar la columna del nombre.')
  }

  if (sugerencias.telefono === undefined) {
    errores.push('No pudimos identificar la columna del teléfono.')
  }

  return {
    encabezados,
    filas,
    sugerencias,
    errores,
  }
}
