
import Papa from 'papaparse'
import { normalizarTelefono } from './telefono'

export const CAMPOS_CSV = [
  'nombre',
  'telefono',
  'dni',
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

export type MapeoCSV = Partial<Record<CampoCSV, number | null>>

export type ResultadoCSV = {
  encabezados: string[]
  filas: string[][]
  sugerencias: Partial<Record<CampoCSV, number>>
  errores: string[]
  advertencias: string[]
}

export type ConsultaCSV = {
  fila: number
  nombre: string
  telefono: string
  telefonoNormalizado: string
  dni: string
  marca: string
  modelo: string
  anio: string
  origen: string
  presupuesto: string
  forma_pago: string
  email: string
  usado: boolean
  nota: string
}

export type ErrorFilaCSV = {
  fila: number
  mensaje: string
}

export type ResultadoMapeoCSV = {
  consultas: ConsultaCSV[]
  errores: ErrorFilaCSV[]
}

export type GrupoCSV = {
  clave: string
  consultas: ConsultaCSV[]
}

const ALIAS: Record<CampoCSV, string[]> = {
  nombre: [
    'nombre',
    'cliente',
    'contacto',
    'nombre completo',
    'titular',
  ],
  telefono: [
    'telefono',
    'celular',
    'whatsapp',
    'movil',
    'telefono contacto',
    'numero',
    'numero de telefono',
  ],
  dni: ['dni', 'documento', 'nro documento', 'numero de documento'],
  marca: ['marca', 'fabricante'],
  modelo: ['modelo', 'vehiculo', 'auto'],
  anio: ['anio', 'ano', 'año modelo', 'modelo año', 'year'],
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

// Excel en Windows suele guardar en Windows-1252; si no es UTF-8 válido, se lee así.
export function decodificarCSV(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

// Los únicos orígenes que acepta la base.
const ORIGENES = [
  'WhatsApp', 'Instagram', 'Facebook', 'Mercado Libre', 'Google',
  'Web propia', 'Salón de ventas', 'Referido', 'Teléfono', 'Otro',
]

const OTRAS_FORMAS: Record<string, string> = {
  wsp: 'WhatsApp', wpp: 'WhatsApp', ig: 'Instagram', fb: 'Facebook',
  marketplace: 'Facebook', facebookmarketplace: 'Facebook', meli: 'Mercado Libre',
  web: 'Web propia', salon: 'Salón de ventas', referidos: 'Referido',
  llamada: 'Teléfono',
}

export function reconocerOrigen(valor: string): string | null {
  const clave = (t: string) => normalizarEncabezado(t).replace(/ /g, '')
  const buscado = clave(valor)

  return ORIGENES.find((o) => clave(o) === buscado) ?? OTRAS_FORMAS[buscado] ?? null
}

export function leerCSV(texto: string): ResultadoCSV {
  const errores: string[] = []
  const advertencias: string[] = []

  const resultado = Papa.parse<string[]>(texto, {
    header: false,
    skipEmptyLines: 'greedy',
    delimiter: '',
  })

  if (resultado.errors.length > 0) {
    errores.push(...resultado.errors.map((error) => error.message))
  }

  const datos = resultado.data

  if (datos.length < 2) {
    return {
      encabezados: datos[0] ?? [],
      filas: [],
      sugerencias: {},
      errores: [...errores, 'El archivo no contiene filas para importar.'],
      advertencias,
    }
  }

  const encabezados = datos[0].map((valor) => valor.trim())

  if (encabezados.every((valor) => !valor)) {
    return {
      encabezados: [],
      filas: [],
      sugerencias: {},
      errores: [...errores, 'No se encontraron encabezados en el archivo.'],
      advertencias,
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
    advertencias.push(
      'No pudimos identificar la columna del nombre. Seleccionala manualmente.',
    )
  }

  if (sugerencias.telefono === undefined) {
    advertencias.push(
      'No pudimos identificar la columna del teléfono. Seleccionala manualmente.',
    )
  }

  return {
    encabezados,
    filas,
    sugerencias,
    errores,
    advertencias,
  }
}

function interpretarUsado(valor: string): boolean {
  const normalizado = normalizarEncabezado(valor)

  return ['si', 'sí', 'true', '1', 'yes', 'x'].includes(normalizado)
}

export function mapearConsultasCSV(
  resultado: ResultadoCSV,
  mapeo: MapeoCSV,
): ResultadoMapeoCSV {
  const consultas: ConsultaCSV[] = []
  const errores: ErrorFilaCSV[] = []

  const indiceNombre = mapeo.nombre
  const indiceTelefono = mapeo.telefono

  if (indiceNombre === undefined || indiceNombre === null) {
    errores.push({
      fila: 0,
      mensaje: 'Seleccioná la columna correspondiente al nombre.',
    })
  }

  if (indiceTelefono === undefined || indiceTelefono === null) {
    errores.push({
      fila: 0,
      mensaje: 'Seleccioná la columna correspondiente al teléfono.',
    })
  }

  if (
    indiceNombre === undefined ||
    indiceNombre === null ||
    indiceTelefono === undefined ||
    indiceTelefono === null
  ) {
    return { consultas, errores }
  }

  resultado.filas.forEach((fila, indiceFila) => {
    const obtener = (campo: CampoCSV): string => {
      const indice = mapeo[campo]

      if (indice === undefined || indice === null) {
        return ''
      }

      return fila[indice] ?? ''
    }

    const nombre = obtener('nombre')
    const telefono = obtener('telefono')
    const telefonoNormalizado = normalizarTelefono(telefono)
    const digitosTelefono = telefonoNormalizado.replace(/\D/g, '')

    const numeroFila = indiceFila + 2

    if (!nombre.trim()) {
      errores.push({
        fila: numeroFila,
        mensaje: 'Falta el nombre del cliente.',
      })
      return
    }

    if (digitosTelefono.length < 7 || digitosTelefono.length > 15) {
      errores.push({
        fila: numeroFila,
        mensaje: 'El teléfono está vacío o no parece válido.',
      })
      return
    }

    // El DNI es opcional: si no parece un DNI, se ignora y no frena la fila.
    const dniArchivo = obtener('dni').replace(/\D/g, '')
    const dni = dniArchivo.length >= 6 && dniArchivo.length <= 9 ? dniArchivo : ''
    const anio = obtener('anio')

    if (anio) {
      const numeroAnio = Number(anio)

      if (
        !Number.isInteger(numeroAnio) ||
        numeroAnio < 1980 ||
        numeroAnio > 2035
      ) {
        errores.push({
          fila: numeroFila,
          mensaje: 'El año debe ser un número entre 1980 y 2035.',
        })
        return
      }
    }

    const origenArchivo = obtener('origen')
    const origen = origenArchivo ? reconocerOrigen(origenArchivo) : 'Otro'

    consultas.push({
      fila: numeroFila,
      nombre: nombre.trim(),
      telefono: telefono.trim(),
      telefonoNormalizado,
      dni,
      marca: obtener('marca'),
      modelo: obtener('modelo'),
      anio,
      origen: origen ?? 'Otro',
      presupuesto: obtener('presupuesto'),
      forma_pago: obtener('forma_pago'),
      email: obtener('email'),
      usado: interpretarUsado(obtener('usado')),
      nota: [obtener('nota'), origen ? '' : `Origen en el archivo: ${origenArchivo}`]
        .filter(Boolean)
        .join('. '),
    })
  })

  return { consultas, errores }
}

export function agruparConsultasCSV(
  consultas: ConsultaCSV[],
): GrupoCSV[] {
  const grupos = new Map<string, ConsultaCSV[]>()

  consultas.forEach((consulta) => {
    const clave = consulta.telefonoNormalizado

    const grupoExistente = grupos.get(clave)

    if (grupoExistente) {
      grupoExistente.push(consulta)
    } else {
      grupos.set(clave, [consulta])
    }
  })

  return Array.from(grupos.entries()).map(([clave, consultasGrupo]) => ({
    clave,
    consultas: consultasGrupo,
  }))
}

// Respaldo: mismas columnas que lee el importador, así se puede volver a cargar.
export function armarCSV(filas: Record<string, string | number | null>[]): string {
  const columnas = ['Nombre', 'Teléfono', 'DNI', 'Marca', 'Modelo', 'Año', 'Origen', 'Presupuesto', 'Forma de pago', 'Email', 'Notas']
  const celda = (v: string | number | null | undefined) => {
    const t = String(v ?? '')
    return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  return [columnas, ...filas.map((f) => columnas.map((c) => f[c]))]
    .map((fila) => fila.map(celda).join(';'))
    .join('\r\n')
}
