import { describe, expect, it } from 'vitest'
import { autoDeUnidad, categoriaUnidad, diasEnStock, FORM_VACIO, filaDeForm, formatearKm, formatearPrecio, leerNumero, validarUnidad, type FormUnidad } from './unidades'

const usado: FormUnidad = { ...FORM_VACIO, marca: 'Toyota', modelo: 'Corolla', version: 'XEI', anio: '2021', km: '45.000', carroceria: 'sedan', color: 'gris' }

describe('unidades', () => {
  it('lee números a la argentina', () => {
    expect(leerNumero('15.000')).toBe(15000)
    expect(leerNumero('15000,5')).toBe(15000.5)
    expect(leerNumero('')).toBeNull()
    expect(leerNumero('abc')).toBeNull()
  })
  it('un usado necesita kilometraje y un 0 km no', () => {
    expect(validarUnidad(usado)).toBeNull()
    expect(validarUnidad({ ...usado, km: '' })).toBe('Falta el kilometraje')
    expect(validarUnidad({ ...usado, tipo: '0km', km: '' })).toBeNull()
  })
  it('pide marca, modelo, versión, año y color', () => {
    expect(validarUnidad({ ...usado, marca: ' ' })).toBe('Falta la marca')
    expect(validarUnidad({ ...usado, version: '' })).toBe('Falta la versión')
    expect(validarUnidad({ ...usado, anio: '1975' })).toBe('El año debe estar entre 1980 y 2035')
    expect(validarUnidad({ ...usado, color: '' })).toBe('Elegí el color')
  })
  it('pide la carrocería y las puertas son opcionales', () => {
    expect(validarUnidad({ ...usado, carroceria: '' })).toBe('Elegí la carrocería')
    expect(validarUnidad({ ...usado, puertas: '' })).toBeNull()
    expect(filaDeForm({ ...usado, carroceria: 'hatchback', puertas: '5' })).toMatchObject({ carroceria: 'hatchback', puertas: 5 })
    expect(filaDeForm(usado).puertas).toBeNull()
  })
  it('describe la categoría de una unidad', () => {
    expect(categoriaUnidad('hatchback', 5)).toBe('Hatchback 5 puertas')
    expect(categoriaUnidad('suv', null)).toBe('SUV')
    expect(categoriaUnidad(null, null)).toBe('')
  })
  it('motos: categoría con cilindrada, sin puertas', () => {
    expect(categoriaUnidad('naked', null, 300)).toBe('Naked 300 cc')
    expect(categoriaUnidad('enduro', null, null)).toBe('Enduro / Trail')
    const moto = { ...usado, tipo_vehiculo: 'moto' as const, carroceria: 'naked', cilindrada: '300', puertas: '4' }
    expect(validarUnidad(moto)).toBeNull()
    expect(validarUnidad({ ...moto, carroceria: '' })).toBe('Elegí la categoría')
    expect(validarUnidad({ ...moto, cilindrada: '' })).toBe('La cilindrada debe estar entre 20 y 3000 cc')
    expect(filaDeForm(moto)).toMatchObject({ tipo_vehiculo: 'moto', cilindrada: 300, puertas: null })
    expect(filaDeForm({ ...usado, cilindrada: '300' })).toMatchObject({ tipo_vehiculo: 'auto', cilindrada: null })
  })
  it('el precio es opcional pero no puede ser inválido', () => {
    expect(validarUnidad({ ...usado, precio: '' })).toBeNull()
    expect(validarUnidad({ ...usado, precio: 'mucho' })).toBe('El precio no es válido')
  })
  it('arma la fila: un 0 km no guarda kilómetros', () => {
    expect(filaDeForm(usado)).toMatchObject({ km: 45000, anio: 2021, precio: null, combustible: null })
    expect(filaDeForm({ ...usado, tipo: '0km', km: '500' }).km).toBeNull()
  })
  it('da formato a precio y kilómetros', () => {
    expect(formatearPrecio(15000, 'USD')).toBe('USD 15.000')
    expect(formatearPrecio(12500000, 'ARS')).toBe('$ 12.500.000')
    expect(formatearPrecio(null, 'USD')).toBe('Consultar')
    expect(formatearKm('usado', 45000)).toBe('45.000 km')
    expect(formatearKm('0km', null)).toBe('0 km')
  })
  it('elegir una unidad completa marca, modelo con versión y año', () => {
    const a = autoDeUnidad({ id: 'u1', marca: 'Toyota', modelo: 'Corolla', version: 'XEI', anio: 2021 })
    expect(a).toMatchObject({ marca: 'Toyota', modelo: 'Corolla XEI', anio: '2021', unidad_id: 'u1', unidad_texto: 'Toyota Corolla XEI 2021' })
  })
  it('cuenta los días en stock hasta hoy o hasta la venta', () => {
    const hoy = new Date('2026-03-31T12:00:00Z')
    expect(diasEnStock('2026-03-01T12:00:00Z', null, hoy)).toBe(30)
    expect(diasEnStock('2026-03-01T12:00:00Z', '2026-03-11T12:00:00Z', hoy)).toBe(10)
    expect(diasEnStock('2026-04-05T12:00:00Z', null, hoy)).toBe(0)
  })
})
