
import { describe, expect, it } from 'vitest'
import { leerCSV } from './csv'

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

  it('avisa si faltan nombre o teléfono', () => {
    const resultado = leerCSV('Marca,Modelo\nFiat,Cronos')

    expect(resultado.errores).toContain(
      'No pudimos identificar la columna del nombre.',
    )
    expect(resultado.errores).toContain(
      'No pudimos identificar la columna del teléfono.',
    )
  })
})
