import { describe, expect, it } from 'vitest'
import {
  claseMarca, contraste, enlaceLegible, estiloMarca, leerCoordenadas, MARCA_VACIA, normalizarFacebook, normalizarGoogle, normalizarHex,
  normalizarInstagram, paramsDeMarca, textoSobre, urlComoLlegar, urlMapa, validarLogo, validarMarca,
} from './marca'

describe('color de marca', () => {
  it('normaliza el HEX', () => {
    expect(normalizarHex('#1E40AF')).toBe('#1e40af')
    expect(normalizarHex('1e40af')).toBe('#1e40af')
    expect(normalizarHex('#14b')).toBe('#1144bb')
    expect(normalizarHex('rojo')).toBeNull()
    expect(normalizarHex('#12345')).toBeNull()
  })
  it('elige texto claro u oscuro según el fondo', () => {
    expect(textoSobre('#1e40af')).toBe('#ffffff')
    expect(textoSobre('#facc15')).toBe('#0b1220')
    expect(textoSobre('#ffffff')).toBe('#0b1220')
    expect(textoSobre('#000000')).toBe('#ffffff')
  })
  it('el color como texto siempre se lee sobre el fondo (4,5 o más)', () => {
    for (const hex of ['#facc15', '#1e40af', '#111827', '#ffffff', '#be185d']) {
      expect(contraste(enlaceLegible(hex, '#f3f5fb'), '#f3f5fb')).toBeGreaterThanOrEqual(4.5)
      expect(contraste(enlaceLegible(hex, '#0a101c'), '#0a101c')).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('sin color la tienda queda con los colores originales', () => {
    expect(estiloMarca(null)).toBeUndefined()
    expect(estiloMarca('nada')).toBeUndefined()
    expect(claseMarca('')).toBe('tienda')
    expect(claseMarca('#1e40af')).toBe('tienda con-marca')
    expect(estiloMarca('#1e40af')).toMatchObject({ '--m-fondo': '#1e40af', '--m-ink': '#ffffff' })
  })
})

describe('redes', () => {
  it('Instagram acepta usuario, @ o enlace', () => {
    for (const t of ['norteautos', '@norteautos', 'instagram.com/norteautos/', 'https://www.instagram.com/norteautos?igsh=abc']) {
      expect(normalizarInstagram(t).valor).toBe('norteautos')
    }
    expect(normalizarInstagram('').valor).toBeNull()
    expect(normalizarInstagram('hola que tal').error).toBeTruthy()
    expect(normalizarInstagram('<script>').error).toBeTruthy()
  })
  it('Facebook acepta nombre o enlace', () => {
    expect(normalizarFacebook('https://www.facebook.com/NorteAutos/').valor).toBe('NorteAutos')
    expect(normalizarFacebook('NorteAutos').valor).toBe('NorteAutos')
    expect(normalizarFacebook('a').error).toBeTruthy()
  })
  it('el perfil de Google solo admite enlaces de Google', () => {
    expect(normalizarGoogle('https://maps.app.goo.gl/abc123').valor).toBeTruthy()
    expect(normalizarGoogle('https://www.google.com/maps/place/Norte').valor).toBeTruthy()
    expect(normalizarGoogle('https://g.page/norteautos').valor).toBeTruthy()
    expect(normalizarGoogle('https://google.com.evil.com/x').error).toBeTruthy()
    expect(normalizarGoogle('http://google.com/maps').error).toBeTruthy()
    expect(normalizarGoogle('javascript:alert(1)').error).toBeTruthy()
  })
})

describe('ubicación', () => {
  it('lee las coordenadas que copia Google Maps', () => {
    expect(leerCoordenadas('-26.8083, -65.2176')).toEqual({ lat: -26.8083, lng: -65.2176 })
    expect(leerCoordenadas('-26.8083 -65.2176')).toEqual({ lat: -26.8083, lng: -65.2176 })
    expect(leerCoordenadas('95, 10')).toBeNull()
    expect(leerCoordenadas('hola')).toBeNull()
  })
  it('arma el mapa y el enlace de cómo llegar', () => {
    expect(urlMapa(-26.8083, -65.2176)).toContain('marker=-26.808300%2C-65.217600')
    expect(urlComoLlegar({ lat: -26.8, lng: -65.2, direccion: null, ciudad: null })).toContain('destination=-26.8,-65.2')
    expect(urlComoLlegar({ lat: null, lng: null, direccion: 'Mate de Luna 1234', ciudad: 'Tucumán' })).toContain('query=Mate%20de%20Luna%201234%2C%20Tucum')
    expect(urlComoLlegar({ lat: null, lng: null, direccion: null, ciudad: null })).toBeNull()
  })
})

describe('logo', () => {
  const ok = { type: 'image/png', size: 100_000, ancho: 400, alto: 300 }
  it('acepta formatos habituales', () => {
    expect(validarLogo(ok)).toBeNull()
    expect(validarLogo({ ...ok, type: 'image/svg+xml' })).toMatch(/PNG, JPG o WebP/)
    expect(validarLogo({ ...ok, size: 6 * 1024 * 1024 })).toMatch(/pesa demasiado/)
    expect(validarLogo({ ...ok, ancho: 32, alto: 32 })).toMatch(/muy chico/)
    expect(validarLogo({ ...ok, ancho: 2000, alto: 200 })).toMatch(/alargada/)
  })
})

describe('formulario de marca', () => {
  it('uno vacío es válido (se restablece)', () => {
    expect(validarMarca(MARCA_VACIA)).toBeNull()
  })
  it('detecta datos mal cargados', () => {
    expect(validarMarca({ ...MARCA_VACIA, color: 'azul' })).toMatch(/color/)
    expect(validarMarca({ ...MARCA_VACIA, coordenadas: 'acá nomás' })).toMatch(/coordenadas/)
    expect(validarMarca({ ...MARCA_VACIA, descripcion: 'x'.repeat(401) })).toMatch(/400/)
    expect(validarMarca({ ...MARCA_VACIA, google_url: 'https://evil.com' })).toMatch(/Google/)
    expect(validarMarca({ ...MARCA_VACIA, nombre_comercial: 'A' })).toMatch(/entre 2 y 60/)
  })
  it('arma los parámetros del guardado', () => {
    const p = paramsDeMarca({ ...MARCA_VACIA, nombre_comercial: ' Norte ', instagram: '@norte', color: '#ABC', coordenadas: '-26.8, -65.2' }, 'a/logo.png')
    expect(p).toMatchObject({ p_nombre_comercial: 'Norte', p_instagram: 'norte', p_color: '#aabbcc', p_lat: -26.8, p_lng: -65.2, p_logo_ruta: 'a/logo.png', p_facebook: '' })
  })
})
