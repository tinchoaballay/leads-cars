import type { CSSProperties } from 'react'

// Identidad de la tienda de cada agencia: color, redes, ubicación y logo. Todo son reglas puras.

export type AgenciaPublica = {
  nombre: string
  whatsapp: string | null
  mostrar_precios: boolean
  descripcion: string | null
  direccion: string | null
  ciudad: string | null
  lat: number | null
  lng: number | null
  horarios: string | null
  instagram: string | null
  facebook: string | null
  google_url: string | null
  color: string | null
  logo: string | null
}

// ---------- Color ----------

// "#1E40AF", "1e40af" o "#14b" → "#1e40af". Si no es un color, null.
export function normalizarHex(texto: string): string | null {
  let t = texto.trim().toLowerCase().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/.test(t)) t = t.split('').map((c) => c + c).join('')
  return /^[0-9a-f]{6}$/.test(t) ? `#${t}` : null
}

const canales = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]

function luminancia(hex: string): number {
  const [r, g, b] = canales(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

const NEGRO = '#0b1220'
const BLANCO = '#ffffff'

// Texto que se lee mejor sobre ese color (para botones y chips).
export const textoSobre = (hex: string) => (contraste(hex, BLANCO) >= contraste(hex, NEGRO) ? BLANCO : NEGRO)

function mezclar(hex: string, con: string, parte: number): string {
  const a = canales(hex)
  const b = canales(con)
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * parte).toString(16).padStart(2, '0')).join('')
}

// El color de marca como texto o enlace: se oscurece o aclara hasta que se lea sobre ese fondo (contraste 4,5).
export function enlaceLegible(hex: string, fondo: string): string {
  const objetivo = luminancia(fondo) > 0.4 ? NEGRO : BLANCO
  for (let p = 0; p <= 1.0001; p += 0.05) {
    const c = mezclar(hex, objetivo, p)
    if (contraste(c, fondo) >= 4.5) return c
  }
  return objetivo
}

const FONDO_CLARO = '#f3f5fb'
const FONDO_OSCURO = '#0a101c'

// Variables CSS de la tienda. Sin color, devuelve undefined y la tienda usa los colores originales.
export function estiloMarca(color: string | null): CSSProperties | undefined {
  const hex = color ? normalizarHex(color) : null
  if (!hex) return undefined
  return {
    '--m-fondo': hex, '--m-solido': hex, '--m-ink': textoSobre(hex),
    '--m-link-c': enlaceLegible(hex, FONDO_CLARO), '--m-link-o': enlaceLegible(hex, FONDO_OSCURO),
  } as CSSProperties
}

export const claseMarca = (color: string | null) => (color && normalizarHex(color) ? 'tienda con-marca' : 'tienda')

export const COLORES_SUGERIDOS = ['#1e40af', '#0f766e', '#15803d', '#b91c1c', '#c2410c', '#be185d', '#7c3aed', '#111827']

// ---------- Redes ----------

export type Resultado = { valor: string | null; error?: string }

// "@norteautos", "instagram.com/norteautos/" o "https://www.instagram.com/norteautos?igsh=1" → "norteautos"
export function normalizarInstagram(texto: string): Resultado {
  let t = texto.trim()
  if (!t) return { valor: null }
  t = t.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/^instagram\.com\//i, '')
  t = t.split(/[/?#]/)[0].replace(/^@/, '')
  return /^[A-Za-z0-9._]{1,30}$/.test(t) ? { valor: t } : { valor: null, error: 'El usuario de Instagram no parece válido (ejemplo: norteautos)' }
}

// "facebook.com/NorteAutos" o "NorteAutos" → "NorteAutos"
export function normalizarFacebook(texto: string): Resultado {
  let t = texto.trim()
  if (!t) return { valor: null }
  t = t.replace(/^https?:\/\//i, '').replace(/^(www\.|m\.)/i, '').replace(/^facebook\.com\//i, '')
  t = t.split(/[/?#]/)[0].replace(/^@/, '')
  return /^[A-Za-z0-9.-]{3,60}$/.test(t) ? { valor: t } : { valor: null, error: 'El nombre de la página de Facebook no parece válido (ejemplo: norteautos)' }
}

export const enlaceInstagram = (u: string) => `https://www.instagram.com/${u}`
export const enlaceFacebook = (u: string) => `https://www.facebook.com/${u}`

// Solo enlaces de Google (perfil de empresa, Maps): nada de sitios ajenos.
const GOOGLE = /^https:\/\/([a-z0-9-]+\.)*(google\.com(\.ar)?|goo\.gl|g\.page|g\.co|share\.google)(\/|$)/i
export function normalizarGoogle(texto: string): Resultado {
  const t = texto.trim()
  if (!t) return { valor: null }
  if (t.length > 300 || !GOOGLE.test(t)) return { valor: null, error: 'Pegá el enlace de tu perfil de Google (empieza con https://)' }
  return { valor: t }
}

// ---------- Ubicación ----------

// "-26.8083, -65.2176" (lo que copia Google Maps) → { lat, lng }
export function leerCoordenadas(texto: string): { lat: number; lng: number } | null {
  const m = texto.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/)
  if (!m) return null
  const lat = Number(m[1])
  const lng = Number(m[2])
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null
}

export const textoCoordenadas = (lat: number | null, lng: number | null) =>
  lat === null || lng === null ? '' : `${lat.toFixed(6)}, ${lng.toFixed(6)}`

// Mapa de OpenStreetMap con el pin en el lugar exacto (sin claves ni costo).
export function urlMapa(lat: number, lng: number): string {
  const d = 0.004
  const caja = [lng - d, lat - d, lng + d, lat + d].map((n) => n.toFixed(6)).join('%2C')
  return `https://www.openstreetmap.org/export/embed.html?bbox=${caja}&layer=mapnik&marker=${lat.toFixed(6)}%2C${lng.toFixed(6)}`
}

export function urlComoLlegar(a: { lat: number | null; lng: number | null; direccion: string | null; ciudad: string | null }): string | null {
  if (a.lat != null && a.lng != null) return `https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}`
  const texto = [a.direccion, a.ciudad].filter(Boolean).join(', ')
  return texto ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(texto)}` : null
}

// ---------- Logo ----------

export const LOGO_TIPOS = ['image/png', 'image/jpeg', 'image/webp']
export const LOGO_MAX_ARCHIVO = 5 * 1024 * 1024

export function validarLogo(d: { type: string; size: number; ancho: number; alto: number }): string | null {
  if (!LOGO_TIPOS.includes(d.type)) return 'El logo tiene que ser PNG, JPG o WebP.'
  if (d.size > LOGO_MAX_ARCHIVO) return 'El archivo pesa demasiado (máximo 5 MB).'
  if (d.ancho < 64 || d.alto < 64) return 'El logo es muy chico (mínimo 64 px de lado).'
  const proporcion = d.ancho / d.alto
  if (proporcion > 4 || proporcion < 0.25) return 'La forma del logo es muy alargada. Probá con una imagen más cuadrada.'
  return null
}

// ---------- Formulario ----------

export type FormMarca = {
  nombre_comercial: string
  descripcion: string
  direccion: string
  ciudad: string
  coordenadas: string
  horarios: string
  instagram: string
  facebook: string
  google_url: string
  color: string
}

export const MARCA_VACIA: FormMarca = {
  nombre_comercial: '', descripcion: '', direccion: '', ciudad: '', coordenadas: '', horarios: '',
  instagram: '', facebook: '', google_url: '', color: '',
}

export function validarMarca(f: FormMarca): string | null {
  const n = f.nombre_comercial.trim()
  if (n && (n.length < 2 || n.length > 60)) return 'El nombre comercial debe tener entre 2 y 60 caracteres.'
  if (f.descripcion.length > 400) return 'La descripción puede tener hasta 400 caracteres.'
  if (f.direccion.length > 150) return 'La dirección es demasiado larga.'
  if (f.ciudad.length > 60) return 'La ciudad es demasiado larga.'
  if (f.horarios.length > 200) return 'Los horarios pueden tener hasta 200 caracteres.'
  if (f.coordenadas.trim() && !leerCoordenadas(f.coordenadas)) return 'Las coordenadas no se entienden. Copialas de Google Maps, por ejemplo: -26.8083, -65.2176'
  if (f.color.trim() && !normalizarHex(f.color)) return 'El color no es válido (ejemplo: #1e40af).'
  return normalizarInstagram(f.instagram).error ?? normalizarFacebook(f.facebook).error ?? normalizarGoogle(f.google_url).error ?? null
}

// Parámetros de la función guardar_marca (sin el logo).
export function paramsDeMarca(f: FormMarca, logoRuta: string | null) {
  const c = leerCoordenadas(f.coordenadas)
  return {
    p_nombre_comercial: f.nombre_comercial.trim(), p_descripcion: f.descripcion.trim(), p_direccion: f.direccion.trim(), p_ciudad: f.ciudad.trim(),
    p_lat: c?.lat ?? null, p_lng: c?.lng ?? null, p_horarios: f.horarios.trim(),
    p_instagram: normalizarInstagram(f.instagram).valor ?? '', p_facebook: normalizarFacebook(f.facebook).valor ?? '',
    p_google_url: normalizarGoogle(f.google_url).valor ?? '', p_color: normalizarHex(f.color) ?? '', p_logo_ruta: logoRuta ?? '',
  }
}
