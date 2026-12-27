import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import { urlFoto, urlLogo } from './fotos'
import { normalizarTelefono } from './dominio/telefono'
import { enlaceWhatsApp, leerRuta, mensajeConsulta, rutaTienda } from './dominio/tienda'
import { claseMarca, estiloMarca, type AgenciaPublica } from './dominio/marca'
import { CabeceraTienda, PieTienda } from './MarcaTienda'
import { claveBusqueda } from './dominio/estadisticas'
import { registrar } from './registroTienda'
import { CARROCERIAS, CATEGORIAS_MOTO, categoriaUnidad, COLORES, formatearKm, formatearPrecio, tituloUnidad } from './dominio/unidades'
import './tienda.css'

type Unidad = {
  id: string; tipo: 'usado' | '0km'; marca: string; modelo: string; version: string; anio: number; km: number | null
  color: string; combustible: string | null; transmision: string | null; precio: number | null; moneda: string
  carroceria: string | null; puertas: number | null; cilindrada?: number | null; tipo_vehiculo?: 'auto' | 'moto'
  estado: 'disponible' | 'reservada'; descripcion: string | null; fotos: string[]
}
type Datos = { agencia: AgenciaPublica; unidades: Unidad[] }

const nombreColor = (c: string) => COLORES.find(([k]) => k === c)?.[1] ?? c

export default function Tienda() {
  const [ruta, setRuta] = useState(() => leerRuta(window.location.pathname)!)
  const [datos, setDatos] = useState<Datos | null | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    const alVolver = () => setRuta(leerRuta(window.location.pathname) ?? ruta)
    window.addEventListener('popstate', alVolver)
    return () => window.removeEventListener('popstate', alVolver)
  }, [ruta])

  // Un solo pedido por visita: trae todo el catálogo y la ficha se arma con eso.
  useEffect(() => {
    supabase!.rpc('tienda_datos', { p_slug: ruta.slug }).then(({ data, error: e }) => {
      if (e) return setError('No pudimos cargar la tienda. Probá de nuevo en un rato.')
      setDatos(data as Datos | null)
      if (data) {
        const ag = (data as Datos).agencia
        document.title = `${ag.nombre} · Vehículos`
        // El logo también es el ícono de la pestaña.
        if (ag.logo) {
          const icono = document.querySelector<HTMLLinkElement>('link[rel~="icon"]') ?? document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'icon' }))
          icono.type = ''
          icono.href = urlLogo(ag.logo)
        }
      }
    })
  }, [ruta.slug])

  function ir(unidad: string | null) {
    const destino = rutaTienda(ruta.slug, unidad ?? undefined)
    window.history.pushState(null, '', destino)
    setRuta({ slug: ruta.slug, unidad })
    window.scrollTo(0, 0)
  }

  if (error) return <main className="tienda"><p className="t-vacio">{error}</p></main>
  if (datos === undefined) return <main className="tienda"><p className="t-vacio">Cargando…</p></main>
  if (datos === null) return <main className="tienda"><p className="t-vacio">Esta tienda no está disponible.</p></main>

  const unidad = ruta.unidad ? datos.unidades.find((u) => u.id === ruta.unidad) : null
  return (
    <main className={claseMarca(datos.agencia.color)} style={estiloMarca(datos.agencia.color)}>
      <CabeceraTienda a={datos.agencia} alInicio={() => ir(null)} />
      {ruta.unidad
        ? unidad
          ? <Detalle u={unidad} datos={datos} slug={ruta.slug} volver={() => ir(null)} />
          : <p className="t-vacio">Esa unidad ya no está disponible. <button className="t-link" onClick={() => ir(null)}>Ver todas</button></p>
        : <Catalogo datos={datos} slug={ruta.slug} abrir={(id) => ir(id)} />}
      <PieTienda a={datos.agencia} />
    </main>
  )
}

function Catalogo({ datos, slug, abrir }: { datos: Datos; slug: string; abrir: (id: string) => void }) {
  const [tipo, setTipo] = useState<'' | 'usado' | '0km'>('')
  const [buscar, setBuscar] = useState('')
  const [carroceria, setCarroceria] = useState('')
  const [vehiculo, setVehiculo] = useState<'' | 'auto' | 'moto'>('')
  const q = buscar.trim().toLowerCase()
  const visibles = datos.unidades.filter((u) =>
    (!tipo || u.tipo === tipo) && (!carroceria || u.carroceria === carroceria) && (!vehiculo || (u.tipo_vehiculo ?? 'auto') === vehiculo) &&
    (!q || `${tituloUnidad(u)} ${nombreColor(u.color)} ${categoriaUnidad(u.carroceria, u.puertas, u.cilindrada ?? null)}`.toLowerCase().includes(q)))
  // Medición anónima: qué unidades se mostraron (una vez por sesión) y qué buscaron sin encontrar nada.
  const idsVisibles = visibles.map((u) => u.id).join(',')
  useEffect(() => {
    if (idsVisibles) void registrar(slug, 'catalogo', idsVisibles.split(','))
  }, [slug, idsVisibles])
  useEffect(() => {
    if (visibles.length > 0 || datos.unidades.length === 0) return
    const clave = claveBusqueda({ texto: q, tipo, carroceria: [...CARROCERIAS, ...CATEGORIAS_MOTO].find(([k]) => k === carroceria)?.[1].toLowerCase() ?? '' })
    if (!clave) return
    const espera = window.setTimeout(() => void registrar(slug, 'busqueda_vacia', [], clave), 1500)
    return () => window.clearTimeout(espera)
  }, [slug, visibles.length, datos.unidades.length, q, tipo, carroceria])
  // Solo se ofrecen las categorías que hoy tienen unidades.
  const hayMotos = datos.unidades.some((u) => u.tipo_vehiculo === 'moto')
  const hayAutos = datos.unidades.some((u) => (u.tipo_vehiculo ?? 'auto') === 'auto')
  const presentes = [...CARROCERIAS, ...CATEGORIAS_MOTO].filter(([k]) =>
    datos.unidades.some((u) => u.carroceria === k && (!vehiculo || (u.tipo_vehiculo ?? 'auto') === vehiculo)))

  return (
    <>
      <h1 className="t-titulo">Nuestros vehículos</h1>
      {datos.agencia.descripcion && <p className="t-hero">{datos.agencia.descripcion}</p>}
      <div className="t-filtros">
        {([['', 'Todos'], ['usado', 'Usados'], ['0km', '0 km']] as const).map(([k, n]) => (
          <button key={k} type="button" className="t-chip" aria-pressed={tipo === k} onClick={() => setTipo(k)}>{n}</button>
        ))}
        {hayMotos && hayAutos && ([['', 'Autos y motos'], ['auto', 'Autos'], ['moto', 'Motos']] as const).map(([k, n]) => (
          <button key={k} type="button" className="t-chip" aria-pressed={vehiculo === k} onClick={() => { setVehiculo(k); setCarroceria('') }}>{n}</button>
        ))}
        <input type="search" placeholder="Buscar marca o modelo" aria-label="Buscar" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      </div>
      {visibles.length === 0 && <p className="t-vacio">{datos.unidades.length === 0 ? 'Pronto vamos a publicar nuevos vehículos.' : 'No hay vehículos con ese filtro.'}</p>}
      {presentes.length > 1 && (
        <div className="t-filtros">
          <button type="button" className="t-chip" aria-pressed={carroceria === ''} onClick={() => setCarroceria('')}>Todas las categorías</button>
          {presentes.map(([k, n]) => (
            <button key={k} type="button" className="t-chip" aria-pressed={carroceria === k} onClick={() => setCarroceria(k)}>{n}</button>
          ))}
        </div>
      )}
      <div className="t-grilla">
        {visibles.map((u) => (
          <a key={u.id} className="t-card" href={rutaTienda(slug, u.id)} onClick={(e) => { e.preventDefault(); abrir(u.id) }}>
            <span className="t-foto">
              {u.fotos[0] ? <img src={urlFoto(u.fotos[0])} alt={tituloUnidad(u)} loading="lazy" /> : <span>Sin foto</span>}
              {u.estado === 'reservada' && <span className="t-sello">Reservado</span>}
            </span>
            <span className="t-datos">
              <b>{u.marca} {u.modelo}</b>
              <span>{u.version} · {u.anio}</span>
              {u.carroceria && <span className="t-sub">{categoriaUnidad(u.carroceria, u.puertas, u.cilindrada ?? null)}</span>}
              <span className="t-sub">{[formatearKm(u.tipo, u.km), u.transmision].filter(Boolean).join(' · ')}</span>
              {datos.agencia.mostrar_precios && <span className="t-precio">{formatearPrecio(u.precio, u.moneda)}</span>}
            </span>
          </a>
        ))}
      </div>
    </>
  )
}

function Detalle({ u, datos, slug, volver }: { u: Unidad; datos: Datos; slug: string; volver: () => void }) {
  const [foto, setFoto] = useState(0)
  const titulo = tituloUnidad(u)
  const enlace = `${window.location.origin}${rutaTienda(slug, u.id)}`
  useEffect(() => { void registrar(slug, 'ficha', [u.id]) }, [slug, u.id])
  const datosFicha: [string, string | null][] = [
    [u.tipo_vehiculo === 'moto' ? 'Categoría' : 'Carrocería', categoriaUnidad(u.carroceria, u.puertas, u.cilindrada ?? null) || null], ['Año', String(u.anio)], ['Kilómetros', formatearKm(u.tipo, u.km) || null], ['Color', nombreColor(u.color)],
    ['Combustible', u.combustible], ['Transmisión', u.transmision],
  ]

  return (
    <>
      <button type="button" className="t-link" onClick={volver}>← Todos los vehículos</button>
      <div className="t-detalle">
        <div>
          <div className="t-galeria">
            {u.fotos.length ? <img src={urlFoto(u.fotos[foto])} alt={titulo} /> : <span>Sin foto</span>}
            {u.estado === 'reservada' && <span className="t-sello">Reservado</span>}
          </div>
          {u.fotos.length > 1 && (
            <div className="t-mini">
              {u.fotos.map((f, i) => (
                <button key={f} type="button" aria-label={`Foto ${i + 1}`} aria-pressed={i === foto} onClick={() => setFoto(i)}>
                  <img src={urlFoto(f)} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <h1 className="t-titulo">{u.marca} {u.modelo}</h1>
          <p className="t-sub">{u.version}</p>
          {datos.agencia.mostrar_precios && <p className="t-precio grande">{formatearPrecio(u.precio, u.moneda)}</p>}
          <dl className="t-ficha">
            {datosFicha.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {u.descripcion && <p className="t-desc">{u.descripcion}</p>}
          {datos.agencia.whatsapp && (
            <a className="t-btn grande" href={enlaceWhatsApp(datos.agencia.whatsapp, mensajeConsulta(titulo, enlace))} target="_blank" rel="noopener"
              onClick={() => void registrar(slug, 'wpp', [u.id])}>Consultar por WhatsApp</a>
          )}
          <Formulario slug={slug} unidad={u.id} />
        </div>
      </div>
    </>
  )
}

function Formulario({ slug, unidad }: { slug: string; unidad: string }) {
  const [estado, setEstado] = useState<'libre' | 'enviando' | 'listo'>('libre')
  const [aviso, setAviso] = useState('')

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setEstado('enviando')
    setAviso('')
    const { error } = await supabase!.rpc('tienda_consultar', {
      p_slug: slug, p_unidad: unidad, p_nombre: f.nombre, p_telefono: normalizarTelefono(f.telefono), p_mensaje: f.mensaje, p_trampa: f.web ?? '',
    })
    if (error) {
      setEstado('libre')
      return setAviso(error.message)
    }
    setEstado('listo')
  }

  if (estado === 'listo') return <div className="t-ok" role="status">¡Gracias! Recibimos tu consulta y la agencia te va a contactar.</div>
  return (
    <form className="t-form" onSubmit={enviar}>
      <h2>Dejanos tu consulta</h2>
      <label>Nombre<input name="nombre" required autoComplete="name" maxLength={80} /></label>
      <label>Teléfono<input name="telefono" type="tel" inputMode="tel" required autoComplete="tel" placeholder="Con código de área" /></label>
      <label>Mensaje (opcional)<textarea name="mensaje" rows={3} maxLength={500} /></label>
      {/* Campo trampa: las personas no lo ven, los bots lo completan. */}
      <input className="t-trampa" name="web" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <p className="t-sub">Al enviar, aceptás que la agencia te contacte.</p>
      {aviso && <div className="t-error" role="alert">{aviso}</div>}
      <button className="t-btn grande" disabled={estado === 'enviando'}>{estado === 'enviando' ? 'Enviando…' : 'Enviar consulta'}</button>
    </form>
  )
}
