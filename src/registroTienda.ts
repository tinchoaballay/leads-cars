import { supabase } from './supabase'

// Registro de visitas y clics de la tienda pública. Anónimo: no guarda quién es la persona, solo contadores.
// No cuenta: al personal de la agencia con sesión abierta, a los robots, ni dos veces lo mismo en una misma sesión del navegador.

type Evento = 'catalogo' | 'ficha' | 'wpp' | 'busqueda_vacia'

const ROBOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|monitor/i
const CLAVE = 'tienda-registrado'

function leerVistos(): Set<string> {
  try { return new Set(JSON.parse(sessionStorage.getItem(CLAVE) ?? '[]') as string[]) } catch { return new Set() }
}
function guardarVistos(v: Set<string>) {
  try { sessionStorage.setItem(CLAVE, JSON.stringify([...v].slice(-500))) } catch { /* sin almacenamiento: se cuenta igual, una vez por carga */ }
}

export async function registrar(slug: string, evento: Evento, unidades: string[] = [], clave?: string): Promise<void> {
  try {
    if (navigator.webdriver || ROBOT.test(navigator.userAgent)) return
    const vistos = leerVistos()
    const marcas = evento === 'busqueda_vacia' ? [`b:${clave ?? ''}`] : unidades.map((u) => `${evento}:${u}`)
    const nuevas = marcas.filter((m) => !vistos.has(m))
    if (!nuevas.length) return
    const { data } = await supabase!.auth.getSession()
    if (data.session) return
    nuevas.forEach((m) => vistos.add(m))
    guardarVistos(vistos)
    const ids = evento === 'busqueda_vacia' ? null : unidades.filter((u) => nuevas.includes(`${evento}:${u}`)).slice(0, 60)
    await supabase!.rpc('tienda_registrar', { p_slug: slug, p_evento: evento, p_unidades: ids, p_clave: clave ?? null })
  } catch {
    /* medir nunca tiene que romper la tienda */
  }
}
