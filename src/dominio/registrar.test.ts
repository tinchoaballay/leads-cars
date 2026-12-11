import { describe, expect, it } from 'vitest'
import { planDeRegistro, type Entrada } from './registrar'

const base: Entrada = { estado: 'charla', sub: null, detalles: [], usado: false, conCredito: false, motivo: '' }
const plan = (e: Partial<Entrada>) => planDeRegistro({ ...base, ...e })

describe('planDeRegistro', () => {
  it('sin respuesta no cuenta como contacto', () => {
    expect(plan({ estado: 'sinresp' })).toMatchObject({ marcas: ['noresp'], tarea: 'Volver a contactar', cuando: 'manana', completo: true })
  })
  it('en charla suma contacto y los detalles elegidos', () => {
    const p = plan({ detalles: ['precio'], usado: true, conCredito: true })
    expect(p.marcas).toEqual(['contacto', 'precio', 'usado', 'financ'])
    expect(p.tarea).toBe('Enviar cotización')
  })
  it('visita agendada pide fecha; ya vino suma agendó y visita', () => {
    expect(plan({ estado: 'visita', sub: 'agendada' })).toMatchObject({ marcas: ['contacto', 'agendo'], tarea: 'Visita / test drive', cuando: 'otra' })
    expect(plan({ estado: 'visita', sub: 'vino' }).marcas).toEqual(['contacto', 'agendo', 'visita'])
  })
  it('visita y cierre no están completos hasta elegir el subnivel', () => {
    expect(plan({ estado: 'visita' }).completo).toBe(false)
    expect(plan({ estado: 'cierre' }).completo).toBe(false)
  })
  it('señó sigue abierto con una tarea; compró cierra sin tarea', () => {
    expect(plan({ estado: 'cierre', sub: 'seno' })).toMatchObject({ resultado: 'reservado', tarea: 'Pedir documentación', cuando: 'd3' })
    expect(plan({ estado: 'cierre', sub: 'compro' })).toMatchObject({ resultado: 'ganado', tarea: null, cuando: 'ninguna' })
  })
  it('perdido exige motivo y "ya compró" deja el score en cero', () => {
    expect(plan({ estado: 'perdido' }).completo).toBe(false)
    expect(plan({ estado: 'perdido', motivo: 'Precio' })).toMatchObject({ resultado: 'perdido', completo: true, marcas: [] })
    expect(plan({ estado: 'perdido', motivo: 'Ya compró' }).marcas).toEqual(['yacompro'])
  })
})
