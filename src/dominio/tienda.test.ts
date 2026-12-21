import { describe, expect, it } from 'vitest'
import { enlaceWhatsApp, leerRuta, mensajeConsulta, slugDeTexto, validarSlug } from './tienda'

describe('tienda', () => {
  it('valida el enlace de la agencia', () => {
    expect(validarSlug('autos-del-norte')).toBeNull()
    expect(validarSlug('ab')).not.toBeNull()
    expect(validarSlug('Autos')).not.toBeNull()
    expect(validarSlug('-autos')).not.toBeNull()
    expect(validarSlug('autos--norte')).not.toBeNull()
  })
  it('arma un enlace desde el nombre', () => {
    expect(slugDeTexto('Autos del Norte S.A.')).toBe('autos-del-norte-s-a')
    expect(slugDeTexto('Cañuelas Motors')).toBe('canuelas-motors')
  })
  it('lee la ruta de la tienda', () => {
    expect(leerRuta('/tienda/mi-agencia')).toEqual({ slug: 'mi-agencia', unidad: null })
    expect(leerRuta('/tienda/mi-agencia/abc-123/')).toEqual({ slug: 'mi-agencia', unidad: 'abc-123' })
    expect(leerRuta('/otra/cosa')).toBeNull()
    expect(leerRuta('/tienda')).toBeNull()
  })
  it('arma el enlace de WhatsApp con el mensaje', () => {
    const url = enlaceWhatsApp('381 555-0100', mensajeConsulta('Toyota Corolla 2020', 'https://x.com/t'))
    expect(url.startsWith('https://wa.me/5493815550100?text=')).toBe(true)
    expect(decodeURIComponent(url)).toContain('Toyota Corolla 2020')
  })
})
