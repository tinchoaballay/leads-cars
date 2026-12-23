import { describe, expect, it } from 'vitest'
import { describirInteres, estaVacio, filaDeInteres, INTERES_VACIO, validarInteres } from './intereses'

describe('intereses del lead', () => {
  it('un interés vacío no se puede guardar', () => {
    expect(estaVacio(INTERES_VACIO)).toBe(true)
    expect(validarInteres(INTERES_VACIO)).toBe('Elegí al menos una característica.')
  })
  it('valida el rango de años', () => {
    const base = { ...INTERES_VACIO, carrocerias: ['hatchback'] }
    expect(validarInteres({ ...base, anio_desde: '2016', anio_hasta: '2020' })).toBeNull()
    expect(validarInteres({ ...base, anio_desde: '2020', anio_hasta: '2016' })).toMatch(/no puede ser mayor/)
    expect(validarInteres({ ...base, anio_desde: '1950' })).toMatch(/entre 1980 y 2035/)
    expect(validarInteres({ ...base, anio_hasta: '2020' })).toBeNull()
  })
  it('arma la fila: lo vacío queda sin pedir', () => {
    expect(filaDeInteres({ ...INTERES_VACIO, carrocerias: ['suv', 'pickup'], anio_desde: '2018', puertas: '5', marca: ' Toyota ' })).toEqual({
      carrocerias: ['suv', 'pickup'], anio_desde: 2018, anio_hasta: null, puertas: 5, tipo: null, marca: 'Toyota', transmision: null, combustible: null,
    })
  })
  it('describe lo que busca', () => {
    const vacio = { carrocerias: null, anio_desde: null, anio_hasta: null, puertas: null, tipo: null, marca: null, transmision: null, combustible: null }
    expect(describirInteres({ ...vacio, carrocerias: ['hatchback'], anio_desde: 2016, anio_hasta: 2020, puertas: 5 })).toBe('Hatchback · 2016 a 2020 · 5 puertas')
    expect(describirInteres({ ...vacio, carrocerias: ['pickup'], anio_desde: 2019 })).toBe('Pickup · desde 2019')
    expect(describirInteres({ ...vacio, carrocerias: ['hatchback', 'sedan'], anio_desde: 2016, anio_hasta: 2020 })).toBe('Hatchback o Sedán · 2016 a 2020')
    expect(describirInteres({ ...vacio, tipo: '0km', transmision: 'Automática' })).toBe('0 km · Automática')
  })
})
