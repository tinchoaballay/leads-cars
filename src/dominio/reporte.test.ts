import { describe, expect, it } from 'vitest'
import { armarReporte, rango, type LeadReporte } from './reporte'

const ahora = new Date(2026, 11, 17, 15) // jueves 17/12/2026

describe('períodos', () => {
  it('calcula las fechas', () => {
    expect(rango('semana', ahora).desde).toEqual(new Date(2026, 11, 14))
    expect(rango('quincena', ahora).desde).toEqual(new Date(2026, 11, 16))
    expect(rango('mes_pasado', ahora)).toEqual({ desde: new Date(2026, 10, 1), hasta: new Date(2026, 11, 1) })
    expect(rango('mes_pasado', new Date(2027, 0, 5)).desde).toEqual(new Date(2026, 11, 1))
    expect(rango('anio', ahora).hasta).toEqual(new Date(2026, 11, 18))
  })
})

describe('reporte', () => {
  const lead = (cambios: Partial<LeadReporte>): LeadReporte => ({
    id: 'a', cliente: 'C', telefono: '1', auto: 'x', origen: 'WhatsApp', vendedorId: 'v', etapa: 'nuevo', motivoPerdida: null,
    creado_en: new Date(2026, 11, 2), cerrado_en: null, primer_contacto_en: null, tareasPendientes: [], ...cambios,
  })

  it('una venta cuenta en el mes en que se cerró, aunque el lead sea anterior', () => {
    const leads = [
      lead({ id: 'viejo', etapa: 'ganado', creado_en: new Date(2026, 10, 5), cerrado_en: new Date(2026, 11, 3) }),
      lead({ id: 'nuevo' }),
      lead({ id: 'fuera', creado_en: new Date(2026, 9, 1) }),
    ]
    const r = armarReporte(leads, [], [{ id: 'v', nombre: 'Vale', rol: 'vendedor' }], rango('mes', ahora), ahora)
    expect(r).toMatchObject({ nuevos: 1, ventas: 1, perdidos: 0, conversion: 100 })
    expect(r.detalle.map((l) => l.id)).toEqual(['viejo', 'nuevo'])
    expect(r.vendedores).toMatchObject([{ nombre: 'Vale', recibidos: 1, ventas: 1 }])
  })

  it('sin leads nuevos no hay conversión', () => {
    expect(armarReporte([], [], [], rango('hoy', ahora), ahora).conversion).toBeNull()
  })
})
