import { supabase } from './supabase'

export const urlFoto = (ruta: string) => supabase!.storage.from('unidades').getPublicUrl(ruta).data.publicUrl

// Achica la foto antes de subirla: lado largo 1600 px, JPEG calidad 80 (unos 200 KB).
export async function comprimirFoto(archivo: File): Promise<Blob> {
  const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => null)
  if (!imagen) throw new Error(`No se pudo leer la foto "${archivo.name}"`)
  const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(imagen.width * escala)
  lienzo.height = Math.round(imagen.height * escala)
  lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  imagen.close()
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.8))
  if (!blob) throw new Error(`No se pudo procesar la foto "${archivo.name}"`)
  return blob
}

export const urlLogo = (ruta: string) => supabase!.storage.from('marcas').getPublicUrl(ruta).data.publicUrl

// El logo se achica a 512 px de lado largo. Los PNG y WebP conservan la transparencia; los JPG siguen siendo JPG.
export async function comprimirLogo(archivo: File): Promise<{ blob: Blob; ext: 'png' | 'jpg'; ancho: number; alto: number }> {
  const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => null)
  if (!imagen) throw new Error('No se pudo leer la imagen')
  const escala = Math.min(1, 512 / Math.max(imagen.width, imagen.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(imagen.width * escala)
  lienzo.height = Math.round(imagen.height * escala)
  lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  const original = { ancho: imagen.width, alto: imagen.height }
  imagen.close()
  const jpg = archivo.type === 'image/jpeg'
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, jpg ? 'image/jpeg' : 'image/png', 0.88))
  if (!blob) throw new Error('No se pudo procesar la imagen')
  return { blob, ext: jpg ? 'jpg' : 'png', ...original }
}
