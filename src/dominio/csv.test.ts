
import { describe, expect, it } from 'vitest'
import {
  agruparConsultasCSV,
  armarCSV,
  decodificarCSV, leerCSV,
  mapearConsultasCSV,
} from './csv'

describe('lector CSV', () => {
  it('reconoce encabezados aunque tengan acentos y mayúsculas', () => {
    const resultado = leerCSV(
      'CLIENTE;Teléfono;AÑO;Correo\nJuan;3815550100;2020;juan@mail.com',
    )

    expect(resultado.sugerencias.nombre).toBe(0)
    expect(resultado.sugerencias.telefono).toBe(1)
    expect(resultado.sugerencias.anio).toBe(2)
    expect(resultado.sugerencias.email).toBe(3)
  })

  it('reconoce columnas en distinto orden', () => {
    const resultado = leerCSV(
      'WhatsApp,Modelo,Nombre,Marca\n3815550100,Cronos,Juan,Fiat',
    )

    expect(resultado.sugerencias.telefono).toBe(0)
    expect(resultado.sugerencias.modelo).toBe(1)
    expect(resultado.sugerencias.nombre).toBe(2)
    expect(resultado.sugerencias.marca).toBe(3)
  })

  it('omite filas vacías', () => {
    const resultado = leerCSV(
      'Nombre,Teléfono\nJuan,3815550100\n\nMaría,3815550200',
    )

    expect(resultado.filas).toHaveLength(2)
  })

  it('advierte si faltan sugerencias para nombre o teléfono', () => {
    const resultado = leerCSV('Marca,Modelo\nFiat,Cronos')

    expect(resultado.advertencias).toHaveLength(2)
    expect(resultado.errores).toHaveLength(0)
  })
})

describe('mapeo de consultas CSV', () => {
  it('mapea los datos usando las columnas seleccionadas', () => {
    const resultado = leerCSV(
      'Cliente;Celular;Marca;Modelo;Año;Tiene usado\nJuan;3815550100;Fiat;Cronos;2020;Sí',
    )

    const mapeo = mapearConsultasCSV(resultado, resultado.sugerencias)

    expect(mapeo.errores).toHaveLength(0)
    expect(mapeo.consultas).toHaveLength(1)

    expect(mapeo.consultas[0]).toMatchObject({
      nombre: 'Juan',
      telefonoNormalizado: '3815550100',
      marca: 'Fiat',
      modelo: 'Cronos',
      anio: '2020',
      usado: true,
    })
  })

  it('permite asignar columnas manualmente', () => {
    const resultado = leerCSV(
      'Columna A;Columna B\nJuan;3815550100',
    )

    const mapeo = mapearConsultasCSV(resultado, {
      nombre: 0,
      telefono: 1,
    })

    expect(mapeo.consultas).toHaveLength(1)
    expect(mapeo.consultas[0].nombre).toBe('Juan')
  })

  it('rechaza filas sin nombre o teléfono válido', () => {
    const resultado = leerCSV(
      'Nombre,Teléfono\n,3815550100\nJuan,123',
    )

    const mapeo = mapearConsultasCSV(resultado, resultado.sugerencias)

    expect(mapeo.consultas).toHaveLength(0)
    expect(mapeo.errores).toHaveLength(2)
  })

  it('rechaza un año fuera del rango permitido', () => {
    const resultado = leerCSV(
      'Nombre,Teléfono,Año\nJuan,3815550100,3000',
    )

    const mapeo = mapearConsultasCSV(resultado, resultado.sugerencias)

    expect(mapeo.consultas).toHaveLength(0)
    expect(mapeo.errores[0].mensaje).toContain('1980 y 2035')
  })
})

describe('agrupación de consultas CSV', () => {
  it('agrupa teléfonos iguales escritos con formatos distintos', () => {
    const resultado = leerCSV(
      'Nombre,Teléfono\nJuan,3815550100\nJuan,0381 15-555-0100\nJuan,+54 9 381 555-0100',
    )

    const mapeo = mapearConsultasCSV(resultado, resultado.sugerencias)
    const grupos = agruparConsultasCSV(mapeo.consultas)

    expect(grupos).toHaveLength(1)
    expect(grupos[0].consultas).toHaveLength(3)
  })

  it('mantiene separados los teléfonos diferentes', () => {
    const resultado = leerCSV(
      'Nombre,Teléfono\nJuan,3815550100\nMaría,3815550200',
    )

    const mapeo = mapearConsultasCSV(resultado, resultado.sugerencias)
    const grupos = agruparConsultasCSV(mapeo.consultas)

    expect(grupos).toHaveLength(2)
  })
})

describe('archivos de Excel', () => {
  it('lee tildes en Windows-1252, reconoce el origen y limita el año', () => {
    const bytes = new Uint8Array(Buffer.from('Nombre;Teléfono;Origen;Año\nJosé Muñoz;3815550101;instagram;2019\nAna;3815550102;Radio;\nLuis;3815550103;;1975\n', 'latin1'))
    const csv = leerCSV(decodificarCSV(bytes.buffer))
    const { consultas, errores } = mapearConsultasCSV(csv, csv.sugerencias)
    expect(consultas[0]).toMatchObject({ nombre: 'José Muñoz', origen: 'Instagram' })
    expect(consultas[1]).toMatchObject({ origen: 'Otro', nota: 'Origen en el archivo: Radio' })
    expect(errores).toHaveLength(1)
  })
})

describe('respaldo', () => {
  it('se puede volver a importar', () => {
    const texto = armarCSV([{ Nombre: 'Ana; "la" Pérez', 'Teléfono': '3815550101', Año: 2020, Origen: 'Referido', Notas: 'Etapa: Nuevo' }])
    const csv = leerCSV(texto)
    const { consultas, errores } = mapearConsultasCSV(csv, csv.sugerencias)
    expect(errores).toHaveLength(0)
    expect(consultas[0]).toMatchObject({ nombre: 'Ana; "la" Pérez', anio: '2020', origen: 'Referido' })
  })
})

describe('DNI', () => {
  it('se lee si parece un DNI y se ignora si no', () => {
    const csv = leerCSV('Nombre;Teléfono;DNI\nAna;3815550101;30.123.456\nLuis;3815550102;abc\n')
    const { consultas, errores } = mapearConsultasCSV(csv, csv.sugerencias)
    expect(errores).toHaveLength(0)
    expect(consultas.map((c) => c.dni)).toEqual(['30123456', ''])
  })
})
