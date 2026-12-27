import { describe, expect, it } from 'vitest'
import { avisoPrueba } from './prueba'

const ahora = new Date(2027, 0, 1, 10, 0) // 1 de enero, 10:00

describe('avisoPrueba', () => {
  it('con más de 7 días es informativo y dice cuántos quedan', () => {
    const a = avisoPrueba(new Date(2027, 0, 13, 18, 0), ahora)!
    expect(a.dias).toBe(12)
    expect(a.nivel).toBe('info')
    expect(a.texto).toContain('vence el')
    expect(a.texto).toContain('quedan 12 días')
  })
  it('entre 4 y 7 días es de aviso', () => {
    expect(avisoPrueba(new Date(2027, 0, 8, 9, 0), ahora)!.nivel).toBe('aviso')
    expect(avisoPrueba(new Date(2027, 0, 5, 9, 0), ahora)!.nivel).toBe('aviso')
  })
  it('con 3 días o menos es urgente', () => {
    expect(avisoPrueba(new Date(2027, 0, 4, 9, 0), ahora)!.nivel).toBe('urgente')
  })
  it('mañana y hoy tienen su texto', () => {
    expect(avisoPrueba(new Date(2027, 0, 2, 9, 0), ahora)!.texto).toMatch(/^Tu prueba gratis vence mañana/)
    expect(avisoPrueba(new Date(2027, 0, 1, 23, 0), ahora)!.texto).toBe('Tu prueba gratis vence hoy')
  })
  it('si ya venció no muestra nada', () => {
    expect(avisoPrueba(new Date(2026, 11, 31, 9, 0), ahora)).toBeNull()
  })
})
