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
      tipo_vehiculo: 'auto', carrocerias: ['suv', 'pickup'], anio_desde: 2018, anio_hasta: null, puertas: 5, cilindrada_desde: null, cilindrada_hasta: null, tipo: null, marca: 'Toyota', transmision: null, combustible: null,
    })
  })
  it('describe lo que busca', () => {
    const vacio = { carrocerias: null, anio_desde: null, anio_hasta: null, puertas: null, tipo: null, marca: null, transmision: null, combustible: null }
    expect(describirInteres({ ...vacio, carrocerias: ['hatchback'], anio_desde: 2016, anio_hasta: 2020, puertas: 5 })).toBe('Hatchback · 2016 a 2020 · 5 puertas')
    expect(describirInteres({ ...vacio, carrocerias: ['pickup'], anio_desde: 2019 })).toBe('Pickup · desde 2019')
    expect(describirInteres({ ...vacio, carrocerias: ['hatchback', 'sedan'], anio_desde: 2016, anio_hasta: 2020 })).toBe('Hatchback o Sedán · 2016 a 2020')
    expect(describirInteres({ ...vacio, tipo: '0km', transmision: 'Automática' })).toBe('0 km · Automática')
  })
  it('motos: el tipo solo no alcanza, pide cilindrada válida y descarta las puertas', () => {
    const moto = { ...INTERES_VACIO, tipo_vehiculo: 'moto' as const }
    expect(estaVacio(moto)).toBe(true)
    expect(validarInteres(moto)).toBe('Elegí al menos una característica.')
    expect(validarInteres({ ...moto, cilindrada_desde: '250', cilindrada_hasta: '400' })).toBeNull()
    expect(validarInteres({ ...moto, cilindrada_desde: '400', cilindrada_hasta: '250' })).toMatch(/no puede ser mayor/)
    expect(validarInteres({ ...moto, cilindrada_desde: '5' })).toMatch(/entre 20 y 3000/)
    expect(filaDeInteres({ ...moto, carrocerias: ['naked'], puertas: '4', cilindrada_desde: '250' })).toMatchObject({
      tipo_vehiculo: 'moto', carrocerias: ['naked'], puertas: null, cilindrada_desde: 250, cilindrada_hasta: null,
    })
    expect(filaDeInteres({ ...INTERES_VACIO, carrocerias: ['suv'], cilindrada_desde: '250' })).toMatchObject({ cilindrada_desde: null })
  })
  it('motos: describe lo que busca', () => {
    const vacio = { carrocerias: null, anio_desde: null, anio_hasta: null, puertas: null, tipo: null, marca: null, transmision: null, combustible: null }
    expect(describirInteres({ ...vacio, tipo_vehiculo: 'moto', carrocerias: ['naked', 'deportiva'], cilindrada_desde: 250, cilindrada_hasta: 400 }))
      .toBe('Moto · Naked o Deportiva · 250 a 400 cc')
    expect(describirInteres({ ...vacio, tipo_vehiculo: 'moto', cilindrada_hasta: 150 })).toBe('Moto · hasta 150 cc')
  })
})
