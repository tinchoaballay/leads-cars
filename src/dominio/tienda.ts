import { numeroWhatsApp } from './telefono'
import { formatearKm, formatearPrecio, tituloUnidad } from './unidades'

// Enlace de la agencia: 3 a 40 letras minúsculas, números o guiones (sin guion al principio ni al final).
export function validarSlug(slug: string): string | null {
  if (slug.length < 3 || slug.length > 40) return 'El enlace debe tener entre 3 y 40 caracteres'
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return 'Usá solo letras minúsculas, números y guiones'
  return null
}

// "Autos del Norte" → "autos-del-norte"
export function slugDeTexto(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
}

// /tienda/mi-agencia → { slug, unidad: null } · /tienda/mi-agencia/<id> → { slug, unidad: id }
export function leerRuta(pathname: string): { slug: string; unidad: string | null } | null {
  const partes = pathname.split('/').filter(Boolean)
  if (partes[0] !== 'tienda' || !partes[1]) return null
  return { slug: partes[1].toLowerCase(), unidad: partes[2] ?? null }
}

export const rutaTienda = (slug: string, unidad?: string) => `/tienda/${slug}${unidad ? `/${unidad}` : ''}`

export function enlaceWhatsApp(numero: string, texto: string): string {
  return `https://wa.me/${numeroWhatsApp(numero)}?text=${encodeURIComponent(texto)}`
}

export const mensajeConsulta = (titulo: string, enlace: string) =>
  `Hola, me interesa el ${titulo} que vi en la tienda online. ${enlace}`

export type UnidadCompartible = {
  marca: string; modelo: string; version: string; anio: number; tipo: string; km: number | null
  precio: number | null; moneda: string
}

// Texto para mandar una unidad por WhatsApp: título, kilómetros, precio (si se muestra y existe) y enlace de la tienda.
export function mensajeCompartir(u: UnidadCompartible, enlace: string | null, mostrarPrecio = true): string {
  const datos = [formatearKm(u.tipo, u.km), mostrarPrecio && u.precio !== null ? formatearPrecio(u.precio, u.moneda) : '']
    .filter(Boolean).join(' · ')
  return [tituloUnidad(u), datos, enlace ? `Mirala acá: ${enlace}` : ''].filter(Boolean).join('\n')
}

// Sin número abre WhatsApp para elegir a quién mandarlo; con número va directo a ese cliente.
export const enlaceCompartir = (texto: string, numero?: string) =>
  `https://wa.me/${numero ? numeroWhatsApp(numero) : ''}?text=${encodeURIComponent(texto)}`
