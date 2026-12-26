import { describe, expect, it } from 'vitest'
import { claveBusqueda, contactos, diagnosticar, variacion, type Rendimiento } from './estadisticas'

const base: Rendimiento = {
  dias: 30, actual: { catalogo: 60, ficha: 20, whatsapp: 0 }, previo: { catalogo: 0, ficha: 0, whatsapp: 0 }, serie: [],
  consultas: 0, consultas_previo: 0, publicada: true, estado: 'disponible', fotos: 8, dias_en_stock: 20,
}
const con = (c: Partial<Rendimiento>) => ({ ...base, ...c })

describe('variación contra el período anterior', () => {
  it('muestra porcentaje, nuevo o nada', () => {
    expect(variacion(14, 10)?.texto).toBe('+40 %')
    expect(variacion(6, 8)).toEqual({ texto: '−25 %', sube: false })
    expect(variacion(5, 0)).toEqual({ texto: 'nuevo', sube: true })
    expect(variacion(10, 10)).toEqual({ texto: 'igual', sube: null })
    expect(variacion(0, 0)).toBeNull()
  })
})

describe('diagnóstico de una unidad', () => {
  it('contactos = clics de WhatsApp + personas vinculadas', () => {
    expect(contactos(con({ actual: { catalogo: 0, ficha: 0, whatsapp: 2 }, consultas: 3 }))).toBe(5)
  })
  it('vendida: solo informa', () => {
    expect(diagnosticar(con({ estado: 'vendida', dias_en_stock: 12 })).detalle).toMatch(/12 días/)
  })
  it('sin publicar: avisa y propone editar', () => {
    const d = diagnosticar(con({ publicada: false }))
    expect(d.nivel).toBe('alerta')
    expect(d.editar).toBe(true)
  })
  it('con pocos datos y poco tiempo no opina', () => {
    expect(diagnosticar(con({ actual: { catalogo: 5, ficha: 2, whatsapp: 0 }, dias_en_stock: 2 })).titulo).toBe('Todavía hay pocos datos')
  })
  it('mucha visita y ningún contacto: precio y fotos', () => {
    const d = diagnosticar(con({ actual: { catalogo: 80, ficha: 45, whatsapp: 0 }, fotos: 2 }))
    expect(d.titulo).toBe('Mucha gente la mira y nadie consulta')
    expect(d.detalle).toMatch(/precio y las fotos/)
    expect(d.detalle).toMatch(/2 fotos: sumá más/)
  })
  it('la misma visita con un contacto ya no es alerta', () => {
    expect(diagnosticar(con({ actual: { catalogo: 80, ficha: 45, whatsapp: 1 } })).nivel).toBe('ok')
  })
  it('aparece pero no la abren', () => {
    expect(diagnosticar(con({ actual: { catalogo: 200, ficha: 6, whatsapp: 0 }, dias_en_stock: 10 })).titulo).toBe('Aparece pero casi nadie la abre')
  })
  it('casi no la ven tras dos semanas', () => {
    expect(diagnosticar(con({ actual: { catalogo: 30, ficha: 4, whatsapp: 0 }, dias_en_stock: 21 })).titulo).toBe('Casi no la ven')
  })
  it('con interés, lo dice; sin nada raro, tampoco inventa', () => {
    expect(diagnosticar(con({ consultas: 2 })).titulo).toBe('Genera interés')
    expect(diagnosticar(base).titulo).toBe('Sin alertas por ahora')
  })
})

describe('búsquedas sin resultado', () => {
  it('arma una clave legible', () => {
    expect(claveBusqueda({ texto: '  Hilux  ', tipo: 'usado', carroceria: 'pickup' })).toBe('hilux · usado · pickup')
    expect(claveBusqueda({ texto: 'h', tipo: '', carroceria: 'suv' })).toBe('suv')
    expect(claveBusqueda({ texto: '', tipo: '', carroceria: '' })).toBeNull()
    expect(claveBusqueda({ texto: 'x'.repeat(200), tipo: '', carroceria: '' })!.length).toBe(80)
  })
})
