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
