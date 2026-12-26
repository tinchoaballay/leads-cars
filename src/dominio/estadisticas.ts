// Rendimiento de cada unidad en la tienda web: reglas puras para leer los números y aconsejar qué hacer.

export type Periodo = { catalogo: number; ficha: number; whatsapp: number }

export type Rendimiento = {
  dias: number
  actual: Periodo
  previo: Periodo
  serie: { dia: string; catalogo: number; ficha: number; whatsapp: number }[]
  consultas: number
  consultas_previo: number
  publicada: boolean
  estado: 'disponible' | 'reservada' | 'vendida'
  fotos: number
  dias_en_stock: number
}

// Umbrales del diagnóstico. Son prudentes a propósito: con pocos datos es mejor no opinar.
export const MIN_VISTAS_CONSULTA = 30 // visitas a la ficha sin ningún contacto para avisar
export const MIN_APARICIONES = 100 // veces que aparece en el catálogo para evaluar si la abren
export const TASA_APERTURA_BAJA = 0.05
export const DIAS_SIN_VISITAS = 14
export const POCAS_VISITAS = 10
export const FOTOS_RECOMENDADAS = 5

// Contactos = clics en WhatsApp + personas vinculadas a la unidad (formulario de la tienda o cargadas a mano).
export const contactos = (r: Pick<Rendimiento, 'actual' | 'consultas'>) => r.actual.whatsapp + r.consultas

export type Variacion = { texto: string; sube: boolean | null }

// Compara con el período anterior: "+40 %", "-25 %", "nuevo" o sin cambios.
export function variacion(actual: number, previo: number): Variacion | null {
  if (actual === 0 && previo === 0) return null
  if (previo === 0) return { texto: 'nuevo', sube: true }
  const pct = Math.round(((actual - previo) / previo) * 100)
  if (pct === 0) return { texto: 'igual', sube: null }
  return { texto: `${pct > 0 ? '+' : '−'}${Math.abs(pct)} %`, sube: pct > 0 }
}

export type Diagnostico = { nivel: 'ok' | 'info' | 'alerta'; titulo: string; detalle: string; editar: boolean }

export function diagnosticar(r: Rendimiento): Diagnostico {
  const c = contactos(r)
  const { catalogo, ficha } = r.actual
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

  if (r.estado === 'vendida') {
    return { nivel: 'info', titulo: 'Unidad vendida', detalle: `Se vendió a los ${plural(r.dias_en_stock, 'día', 'días')} de cargarla.`, editar: false }
  }
  if (!r.publicada) {
    return { nivel: 'alerta', titulo: 'No está en la tienda web', detalle: 'Mientras no la publiques no recibe visitas online. Tildá "Publicar en la tienda web" en la unidad.', editar: true }
  }
  if (catalogo + ficha < 20 && r.dias_en_stock < 7) {
    return { nivel: 'info', titulo: 'Todavía hay pocos datos', detalle: 'Esperá una semana de visitas antes de sacar conclusiones.', editar: false }
  }
  if (ficha >= MIN_VISTAS_CONSULTA && c === 0) {
    const fotos = r.fotos < FOTOS_RECOMENDADAS ? ` Además tiene ${plural(r.fotos, 'foto', 'fotos')}: sumá más.` : ''
    return { nivel: 'alerta', titulo: 'Mucha gente la mira y nadie consulta', detalle: `Tuvo ${plural(ficha, 'visita', 'visitas')} a la ficha y ningún contacto. Revisá el precio y las fotos.${fotos}`, editar: true }
  }
  if (catalogo >= MIN_APARICIONES && ficha / catalogo < TASA_APERTURA_BAJA) {
    return { nivel: 'alerta', titulo: 'Aparece pero casi nadie la abre', detalle: `Salió ${catalogo} veces en el catálogo y solo la abrieron ${ficha}. Probá con una foto de portada más atractiva.`, editar: true }
  }
  if (ficha < POCAS_VISITAS && r.dias_en_stock >= DIAS_SIN_VISITAS) {
    return { nivel: 'alerta', titulo: 'Casi no la ven', detalle: `Lleva ${plural(r.dias_en_stock, 'día', 'días')} en stock y tuvo ${plural(ficha, 'visita', 'visitas')} a la ficha en el período. Mejorá las fotos y la descripción, o revisá el precio.`, editar: true }
  }
  if (c > 0) {
    return { nivel: 'ok', titulo: 'Genera interés', detalle: `Tiene ${plural(c, 'contacto', 'contactos')} en el período. Seguí a los interesados desde Leads.`, editar: false }
  }
  return { nivel: 'ok', titulo: 'Sin alertas por ahora', detalle: 'Los números no muestran nada raro. Seguí mirándola de vez en cuando.', editar: false }
}

// Texto de una búsqueda que no devolvió nada (por ejemplo "hilux · usado · suv"). null si no hay nada que registrar.
export function claveBusqueda(f: { texto: string; tipo: string; carroceria: string }): string | null {
  const texto = f.texto.trim().toLowerCase().replace(/\s+/g, ' ')
  const partes = [texto.length >= 2 ? texto : '', f.tipo, f.carroceria].filter(Boolean)
  return partes.length ? partes.join(' · ').slice(0, 80) : null
}
