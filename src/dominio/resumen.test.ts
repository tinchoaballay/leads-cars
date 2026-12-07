import { expect, it } from 'vitest'
import { numeros, type LeadResumen } from './resumen'
import { CONFIG_INICIAL, type Etapa } from './tipos'

const ahora = new Date(2026, 11, 7, 12)
const lead = (etapa: Etapa, minutos: number | null = null): LeadResumen => ({
  etapa, credito: null, temperatura_manual: null, ultima_interaccion: ahora, senales: [], tareas: [],
  creado_en: ahora, primer_contacto_en: minutos === null ? null : new Date(ahora.getTime() + minutos * 60000),
})

it('cuenta abiertos, ventas, conversión y primera respuesta', () => {
  const n = numeros([lead('nuevo'), lead('ganado', 30), lead('perdido', 60), lead('contactado')], CONFIG_INICIAL, ahora)
  expect(n).toMatchObject({ abiertos: 2, sinTarea: 2, ganados: 1, conversion: 25, minutosRespuesta: 45 })
})

it('sin leads no divide por cero', () => {
  expect(numeros([], CONFIG_INICIAL, ahora)).toMatchObject({ conversion: 0, minutosRespuesta: null })
})
