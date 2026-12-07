import { expect, it } from 'vitest'
import { normalizarTelefono, numeroWhatsApp } from './telefono'

it('las distintas formas de escribir un celular dan el mismo número', () => {
  for (const t of ['381 555-0100', '0381 15 555-0100', '+54 9 381 555 0100', '543815550100']) {
    expect(normalizarTelefono(t)).toBe('3815550100')
    expect(numeroWhatsApp(t)).toBe('5493815550100')
  }
  expect(normalizarTelefono('011 15 5555-0100')).toBe('1155550100')
})

it('respeta los números de otro país', () => {
  expect(numeroWhatsApp('+598 99 123 456')).toBe('59899123456')
})
