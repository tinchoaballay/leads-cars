import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import { comprimirLogo, urlLogo } from './fotos'
import { numeroWhatsApp } from './dominio/telefono'
import { rutaTienda, validarSlug } from './dominio/tienda'
import {
  claseMarca, COLORES_SUGERIDOS, estiloMarca, leerCoordenadas, MARCA_VACIA, normalizarFacebook, normalizarGoogle, normalizarHex,
  normalizarInstagram, paramsDeMarca, textoCoordenadas, validarLogo, validarMarca, type AgenciaPublica, type FormMarca,
} from './dominio/marca'
import { CabeceraTienda, PieTienda } from './MarcaTienda'
import './tienda.css'

type Fila = {
  id: string; nombre: string; slug: string; whatsapp: string | null; mostrar_precios: boolean
  nombre_comercial: string | null; descripcion: string | null; direccion: string | null; ciudad: string | null
  lat: number | null; lng: number | null; horarios: string | null; instagram: string | null; facebook: string | null
  google_url: string | null; color_principal: string | null; logo_ruta: string | null
}
type Basicos = { slug: string; whatsapp: string; precios: boolean }
// El logo nuevo se sube recién al guardar; mientras tanto se ve desde la memoria del navegador.
type LogoNuevo = { blob: Blob; ext: 'png' | 'jpg'; vista: string }

const COLUMNAS = 'id,nombre,slug,whatsapp,mostrar_precios,nombre_comercial,descripcion,direccion,ciudad,lat,lng,horarios,instagram,facebook,google_url,color_principal,logo_ruta'

// Busca la dirección en OpenStreetMap (gratis, sin clave) y devuelve el punto.
async function ubicarDireccion(texto: string): Promise<{ lat: number; lng: number; nombre: string } | null> {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ar&q=${encodeURIComponent(texto)}`, { headers: { 'Accept-Language': 'es' } })
  if (!r.ok) throw new Error('El buscador de direcciones no respondió')
  const datos = (await r.json()) as { lat: string; lon: string; display_name: string }[]
  return datos[0] ? { lat: Number(datos[0].lat), lng: Number(datos[0].lon), nombre: datos[0].display_name } : null
}

// Hoja del gerente: enlace, contacto y cómo se ve la tienda (logo, color, ubicación, redes).
export default function ConfigTienda({ cerrar }: { cerrar: () => void }) {
  const db = supabase!
  const [fila, setFila] = useState<Fila | null>(null)
  const [b, setB] = useState<Basicos>({ slug: '', whatsapp: '', precios: true })
  const [m, setM] = useState<FormMarca>(MARCA_VACIA)
  const [logoRuta, setLogoRuta] = useState<string | null>(null)
  const [logoNuevo, setLogoNuevo] = useState<LogoNuevo | null>(null)
  const [aviso, setAviso] = useState('')
  const [avisoUbicar, setAvisoUbicar] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [ubicando, setUbicando] = useState(false)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    void db.from('agencias').select(COLUMNAS).limit(1).single().then(({ data, error }) => {
      if (error) return setAviso(error.message)
      const d = data as Fila
      setFila(d)
      setB({ slug: d.slug, whatsapp: d.whatsapp ?? '', precios: d.mostrar_precios })
      setM({
        nombre_comercial: d.nombre_comercial ?? '', descripcion: d.descripcion ?? '', direccion: d.direccion ?? '', ciudad: d.ciudad ?? '',
        coordenadas: textoCoordenadas(d.lat, d.lng), horarios: d.horarios ?? '', instagram: d.instagram ?? '', facebook: d.facebook ?? '',
        google_url: d.google_url ?? '', color: d.color_principal ?? '',
      })
      setLogoRuta(d.logo_ruta)
    })
  }, [db])

  const poner = (c: Partial<FormMarca>) => setM((x) => ({ ...x, ...c }))

  async function elegirLogo(archivo: File | undefined) {
    if (!archivo) return
    setAviso('')
    try {
      const { blob, ext, ancho, alto } = await comprimirLogo(archivo)
      const problema = validarLogo({ type: archivo.type, size: archivo.size, ancho, alto })
      if (problema) return setAviso(problema)
      if (logoNuevo) URL.revokeObjectURL(logoNuevo.vista)
      setLogoNuevo({ blob, ext, vista: URL.createObjectURL(blob) })
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo cargar el logo')
    }
  }

  function quitarLogo() {
    if (logoNuevo) URL.revokeObjectURL(logoNuevo.vista)
    setLogoNuevo(null)
    setLogoRuta(null)
  }

  async function ubicar() {
    const texto = [m.direccion, m.ciudad].map((x) => x.trim()).filter(Boolean).join(', ')
    if (!texto) return setAvisoUbicar('Primero escribí la dirección y la ciudad.')
    setUbicando(true)
    setAvisoUbicar('')
    try {
      const r = await ubicarDireccion(texto)
      if (!r) setAvisoUbicar('No encontramos esa dirección. Probá con calle, número y ciudad, o pegá las coordenadas de Google Maps.')
      else {
        poner({ coordenadas: textoCoordenadas(r.lat, r.lng) })
        setAvisoUbicar(`Ubicamos: ${r.nombre}. Mirá el mapa en "Así se ve", más abajo. Si el pin no cae bien, corregí las coordenadas.`)
      }
    } catch {
      setAvisoUbicar('No pudimos buscar la dirección ahora. Pegá las coordenadas de Google Maps.')
    }
    setUbicando(false)
  }

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!fila) return
    const slug = b.slug.trim().toLowerCase()
    const problema = validarSlug(slug) ?? validarMarca(m)
    if (problema) return setAviso(problema)
    const wpp = b.whatsapp.trim() ? numeroWhatsApp(b.whatsapp) : ''
    setOcupado(true)
    setAviso('')

    // 1) Sube el logo nuevo (si hay). Si algo falla después, se borra.
    let rutaNueva: string | null = null
    if (logoNuevo) {
      rutaNueva = `${fila.id}/logo-${Date.now()}.${logoNuevo.ext}`
      const { error } = await db.storage.from('marcas').upload(rutaNueva, logoNuevo.blob, { contentType: logoNuevo.ext === 'jpg' ? 'image/jpeg' : 'image/png' })
      if (error) { setOcupado(false); return setAviso(`No se pudo subir el logo: ${error.message}`) }
    }
    const ruta = rutaNueva ?? logoRuta

    // 2) Guarda enlace y contacto, y después la identidad.
    const r1 = await db.rpc('guardar_tienda', { p_slug: slug, p_whatsapp: wpp, p_mostrar_precios: b.precios })
    const r2 = r1.error ? r1 : await db.rpc('guardar_marca', paramsDeMarca(m, ruta))
    if (r2.error) {
      if (rutaNueva) await db.storage.from('marcas').remove([rutaNueva])
      setOcupado(false)
      return setAviso(r2.error.message)
    }

    // 3) El logo anterior ya no se usa: se borra.
    if (fila.logo_ruta && fila.logo_ruta !== ruta) await db.storage.from('marcas').remove([fila.logo_ruta])
    if (logoNuevo) URL.revokeObjectURL(logoNuevo.vista)
    setLogoNuevo(null)
    setLogoRuta(ruta)
    setFila({ ...fila, slug, logo_ruta: ruta })
    setB({ ...b, slug, whatsapp: wpp })
    setOcupado(false)
    setAviso('Guardado. Ya podés ver los cambios en tu tienda.')
  }

  function restablecer() {
    poner({ color: '' })
    quitarLogo()
  }

  const enlace = fila ? `${window.location.origin}${rutaTienda(fila.slug)}` : ''
  async function copiar() {
    try { await navigator.clipboard.writeText(enlace); setCopiado(true) } catch { setAviso('No se pudo copiar. Seleccionalo y copialo a mano.') }
  }

  // Cómo se vería la tienda con lo que está cargado ahora (sin guardar).
  const coords = leerCoordenadas(m.coordenadas)
  const previa: AgenciaPublica | null = fila && {
    nombre: m.nombre_comercial.trim() || fila.nombre, whatsapp: b.whatsapp.trim() ? numeroWhatsApp(b.whatsapp) : null, mostrar_precios: b.precios,
    descripcion: m.descripcion.trim() || null, direccion: m.direccion.trim() || null, ciudad: m.ciudad.trim() || null,
    lat: coords?.lat ?? null, lng: coords?.lng ?? null, horarios: m.horarios.trim() || null,
    instagram: normalizarInstagram(m.instagram).valor, facebook: normalizarFacebook(m.facebook).valor, google_url: normalizarGoogle(m.google_url).valor,
    color: normalizarHex(m.color), logo: logoRuta,
  }
  const logoVisible = logoNuevo ? logoNuevo.vista : logoRuta ? urlLogo(logoRuta) : null
  const color = normalizarHex(m.color)

  return (
    <div className="fondo">
      <div className="hoja" role="dialog" aria-modal="true" aria-label="Mi tienda web">
        <div className="fila">
          <h1>Mi tienda web</h1>
          <button className="btn sm" type="button" onClick={cerrar}>Cerrar</button>
        </div>
        {!fila && !aviso && <p className="sub">Cargando…</p>}
        {fila && previa && (
          <>
            <p className="sub">Tus clientes ven las unidades que marques como "Publicar en la tienda web" y te consultan desde ahí: la consulta entra sola como lead de origen "Web propia".</p>
            <div className="notice">
              <b>{enlace}</b>
              <span className="acciones">
                <button type="button" className="btn sm" onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar enlace'}</button>
                <a className="btn sm" href={enlace} target="_blank" rel="noopener">Abrir tienda</a>
              </span>
            </div>
            <form className="f" onSubmit={guardar}>
              <div className="titulo">Enlace y contacto</div>
              <label>Nombre del enlace<input value={b.slug} onChange={(e) => setB({ ...b, slug: e.target.value })} autoComplete="off" /></label>
              <label>WhatsApp de la agencia<input type="tel" inputMode="tel" value={b.whatsapp} onChange={(e) => setB({ ...b, whatsapp: e.target.value })} placeholder="Con código de área, ej. 381 555-0100" /></label>
              <label className="chk"><input type="checkbox" checked={b.precios} onChange={(e) => setB({ ...b, precios: e.target.checked })} /> Mostrar los precios en la tienda</label>
              <p className="sub">Si cambiás el nombre del enlace, los enlaces que ya compartiste dejan de funcionar.</p>

              <div className="titulo">Identidad</div>
              <label>Nombre comercial<input value={m.nombre_comercial} maxLength={60} onChange={(e) => poner({ nombre_comercial: e.target.value })} placeholder={fila.nombre} /></label>
              <div className="logo-fila">
                <span className="logo-caja">{logoVisible ? <img src={logoVisible} alt="Logo actual" /> : <span className="sub">Sin logo</span>}</span>
                <span className="acciones">
                  <label className="btn sm subir">{logoVisible ? 'Cambiar logo' : 'Subir logo'}
                    <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { void elegirLogo(e.target.files?.[0]); e.target.value = '' }} />
                  </label>
                  {logoVisible && <button type="button" className="btn sm" onClick={quitarLogo}>Quitar</button>}
                </span>
              </div>
              <p className="sub">PNG, JPG o WebP. Se achica solo; se ve mejor con fondo transparente o liso.</p>

              <div className="titulo">Color principal</div>
              <div className="chips" role="group" aria-label="Colores sugeridos">
                {COLORES_SUGERIDOS.map((c) => (
                  <button type="button" key={c} className="muestra" style={{ background: c }} aria-label={`Color ${c}`} aria-pressed={color === c} onClick={() => poner({ color: c })} />
                ))}
              </div>
              <div className="grilla">
                <label>Elegir<input type="color" value={color ?? '#1e40af'} onChange={(e) => poner({ color: e.target.value })} /></label>
                <label>Código HEX<input value={m.color} onChange={(e) => poner({ color: e.target.value })} placeholder="Color original" autoComplete="off" /></label>
              </div>
              <p className="sub">El color de los botones y detalles. El texto se ajusta solo para que siempre se lea bien.</p>
              {(color || logoVisible) && <button type="button" className="link" onClick={restablecer}>Restablecer logo y color originales</button>}

              <div className="titulo">Sobre la agencia</div>
              <label>Descripción breve<textarea rows={3} maxLength={400} value={m.descripcion} onChange={(e) => poner({ descripcion: e.target.value })} placeholder="Ej.: Más de 20 años vendiendo autos usados y 0 km en Tucumán." /></label>
              <label>Horarios de atención<textarea rows={2} maxLength={200} value={m.horarios} onChange={(e) => poner({ horarios: e.target.value })} placeholder={'Lun a Vie 9 a 18\nSáb 9 a 13'} /></label>

              <div className="titulo">Ubicación</div>
              <label>Dirección<input value={m.direccion} maxLength={150} onChange={(e) => poner({ direccion: e.target.value })} placeholder="Av. Mate de Luna 1234" autoComplete="off" /></label>
              <label>Ciudad<input value={m.ciudad} maxLength={60} onChange={(e) => poner({ ciudad: e.target.value })} placeholder="San Miguel de Tucumán" autoComplete="off" /></label>
              <button type="button" className="btn" disabled={ubicando} onClick={() => void ubicar()}>{ubicando ? 'Buscando…' : 'Ubicar en el mapa'}</button>
              {avisoUbicar && <div className="notice" role="status">{avisoUbicar}</div>}
              <label>Coordenadas (se completan solas)<input value={m.coordenadas} onChange={(e) => poner({ coordenadas: e.target.value })} placeholder="-26.8083, -65.2176" autoComplete="off" /></label>
              <p className="sub">Si el pin no cae bien: en Google Maps tocá el lugar exacto sin soltar, copiá los números que aparecen y pegalos acá.</p>

              <div className="titulo">Redes y opiniones</div>
              <label>Instagram<input value={m.instagram} onChange={(e) => poner({ instagram: e.target.value })} placeholder="@tuagencia" autoComplete="off" /></label>
              <label>Facebook<input value={m.facebook} onChange={(e) => poner({ facebook: e.target.value })} placeholder="facebook.com/tuagencia" autoComplete="off" /></label>
              <label>Perfil de Google (opiniones)<input type="url" value={m.google_url} onChange={(e) => poner({ google_url: e.target.value })} placeholder="https://maps.app.goo.gl/..." autoComplete="off" /></label>
              <p className="sub">En Google Maps buscá tu agencia, tocá "Compartir" y pegá el enlace. La tienda muestra un botón "Ver opiniones en Google".</p>

              <div className="titulo">Así se ve</div>
              <div className="vista-previa" aria-label="Vista previa de la tienda">
                <div className={claseMarca(m.color)} style={estiloMarca(m.color)}>
                  <CabeceraTienda a={previa} logoUrl={logoVisible} alInicio={() => undefined} />
                  <h2 className="t-titulo">Nuestros vehículos</h2>
                  {previa.descripcion && <p className="t-hero">{previa.descripcion}</p>}
                  <div className="t-filtros">
                    <button type="button" className="t-chip" aria-pressed="true">Todos</button>
                    <button type="button" className="t-chip" aria-pressed="false">Usados</button>
                    <span className="t-btn">Consultar</span>
                  </div>
                  <PieTienda a={previa} />
                </div>
              </div>

              {aviso && <div className="notice" role="status">{aviso}</div>}
              <button className="btn p big" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
            </form>
          </>
        )}
        {!fila && aviso && <div className="notice" role="alert">{aviso}</div>}
      </div>
    </div>
  )
}
