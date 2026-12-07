import { describe, expect, it } from 'vitest'
import { paraHoy } from './paraHoy'
import { aplicarRegistro, cambiarEtapa, tipoDeTarea } from './registrar'
import { agregarSenal, calcularScore, temperatura } from './score'
import { CONFIG_INICIAL as cfg, type Lead, type Senal, type Tarea } from './tipos'

const ahora = new Date(2026, 11, 7, 12, 0)
const hace = (horas: number) => new Date(ahora.getTime() - horas * 3600e3)
const lead = (cambios: Partial<Lead> = {}): Lead => ({
  etapa: 'contactado', credito: null, temperatura_manual: null,
  ultima_interaccion: ahora, senales: [], tareas: [], ...cambios,
})
const tarea = (horas: number): Tarea => ({ id: 't', tipo: 'Llamar', vence_en: hace(-horas), estado: 'pendiente' })
const score = (l: Lead) => calcularScore(l, cfg, ahora).score
const calientes: Senal[] = ['contacto', 'precio', 'financ', 'presupuesto', 'agendo', 'visita']

describe('score', () => {
  it('arranca en 10 y suma las señales', () => {
    expect(score(lead())).toBe(10)
    expect(score(lead({ senales: ['contacto', 'precio'] }))).toBe(30)
  })
  it('no pasa de 100 ni baja de 0', () => {
    expect(score(lead({ senales: [...calientes, 'oferta', 'usado'] }))).toBe(100)
    expect(score(lead({ senales: ['descarto'] }))).toBe(0)
  })
  it('"ya compró" lo deja en 0', () => {
    expect(score(lead({ senales: [...calientes, 'yacompro'] }))).toBe(0)
  })
  it('baja 2 por día después de 3 días, con tope de 40', () => {
    const senales: Senal[] = ['contacto', 'precio']
    expect(score(lead({ senales, ultima_interaccion: hace(3 * 24) }))).toBe(30)
    expect(score(lead({ senales, ultima_interaccion: hace(5 * 24) }))).toBe(26)
    expect(score(lead({ senales: calientes, ultima_interaccion: hace(100 * 24) }))).toBe(45)
  })
  it('un lead cerrado no baja', () => {
    expect(score(lead({ etapa: 'ganado', senales: ['contacto'], ultima_interaccion: hace(240) }))).toBe(20)
  })
  it('temperatura por umbrales, y la manual manda', () => {
    expect(temperatura(lead({ senales: ['contacto'] }), cfg, ahora)).toBe('frio')
    expect(temperatura(lead({ senales: ['contacto', 'precio', 'usado'] }), cfg, ahora)).toBe('tibio')
    expect(temperatura(lead({ senales: calientes }), cfg, ahora)).toBe('caliente')
    expect(temperatura(lead({ temperatura_manual: 'caliente' }), cfg, ahora)).toBe('caliente')
  })
  it('"sin respuesta" cuenta hasta 3; las demás, una vez', () => {
    let s: Senal[] = []
    for (let i = 0; i < 5; i++) s = agregarSenal(agregarSenal(s, 'sinresp'), 'precio')
    expect(s.filter((x) => x === 'sinresp')).toHaveLength(3)
    expect(s.filter((x) => x === 'precio')).toHaveLength(1)
  })
})

describe('registrar y etapas', () => {
  it('hablar con un lead nuevo lo pasa a contactado', () => {
    expect(aplicarRegistro(lead({ etapa: 'nuevo' }), ['contacto'], ahora).etapa).toBe('contactado')
    expect(aplicarRegistro(lead({ etapa: 'nuevo' }), ['noresp'], ahora).etapa).toBe('nuevo')
  })
  it('agendar y ofertar mueven la etapa', () => {
    expect(aplicarRegistro(lead(), ['agendo'], ahora).etapa).toBe('visita')
    expect(aplicarRegistro(lead(), ['oferta'], ahora).etapa).toBe('negociacion')
    expect(aplicarRegistro(lead({ etapa: 'reservado' }), ['oferta'], ahora).etapa).toBe('reservado')
  })
  it('cerrar cancela las tareas pendientes', () => {
    expect(cambiarEtapa(lead({ tareas: [tarea(1)] }), 'perdido').tareas[0].estado).toBe('cancelada')
  })
  it('sugiere el tipo de próxima tarea', () => {
    expect(tipoDeTarea(['precio', 'agendo'])).toBe('Visita / test drive')
    expect(tipoDeTarea(['precio'])).toBe('Enviar cotización')
    expect(tipoDeTarea(['noresp'])).toBe('Volver a contactar')
    expect(tipoDeTarea(['contacto'])).toBe('Llamar')
  })
})

describe('para hoy', () => {
  it('ordena por urgencia y deja afuera lo que no es de hoy', () => {
    const casos = {
      sinTarea: lead(),
      otroDia: lead({ tareas: [tarea(48)] }),
      hoy: lead({ tareas: [tarea(2)] }),
      caliente: lead({ senales: calientes, ultima_interaccion: hace(50), tareas: [tarea(48)] }),
      credito: lead({ credito: 'propio', tareas: [tarea(48)] }),
      vencida: lead({ tareas: [tarea(-2)] }),
      cerrado: lead({ etapa: 'perdido' }),
    }
    const nombres = paraHoy(Object.entries(casos).map(([nombre, l]) => ({ ...l, nombre })), cfg, ahora).map((r) => r.lead.nombre)
    expect(nombres).toEqual(['vencida', 'credito', 'caliente', 'hoy', 'sinTarea'])
  })
})
