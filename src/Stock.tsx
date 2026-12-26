import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { todo } from './todo'
import { ETAPAS } from './dominio/tipos'
import ConfigTienda from './ConfigTienda'
import Rendimiento from './Rendimiento'
import { enlaceCompartir, mensajeCompartir, rutaTienda } from './dominio/tienda'
import { comprimirFoto, urlFoto } from './fotos'
import {
  CARROCERIAS, categoriaUnidad, COLORES, COMBUSTIBLES, diasEnStock, PUERTAS, nombreCarroceria, ESTADOS_UNIDAD, FORM_VACIO, filaDeForm, formatearKm, formatearPrecio, MAX_FOTOS, TIPOS,
  TRANSMISIONES, tituloUnidad, validarUnidad, type EstadoUnidad, type FormUnidad,
} from './dominio/unidades'

const MARCAS = ['Chevrolet', 'Citroën', 'Fiat', 'Ford', 'Honda', 'Hyundai', 'Jeep', 'Nissan', 'Peugeot', 'Renault', 'Toyota', 'Volkswagen']
const BUCKET = 'unidades'

type Foto = { id: string; ruta: string; orden: number }
type Unidad = {
  id: string; agencia_id: string; tipo: 'usado' | '0km'; marca: string; modelo: string; version: string; anio: number
  km: number | null; carroceria: string | null; puertas: number | null; color: string; combustible: string | null; transmision: string | null; precio: number | null
  moneda: string; descripcion: string | null; estado: EstadoUnidad; publicada: boolean; unidad_fotos: Foto[]
  creada_en: string; vendida_en: string | null
}
type Consulta = { total: number; abiertas: number }
type Vistas = { catalogo: number; ficha: number; whatsapp: number }
type Busqueda = { clave: string; veces: number }

const fotosOrdenadas = (u: Unidad) => [...u.unidad_fotos].sort((a, b) => a.orden - b.orden)
const nombreColor = (c: string) => COLORES.find(([k]) => k === c)?.[1] ?? c

export default function Stock({ esGerente }: { esGerente: boolean }) {
  const db = supabase!
  const [unidades, setUnidades] = useState<Unidad[] | null>(null)
  const [agenciaId, setAgenciaId] = useState('')
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [abierta, setAbierta] = useState<Unidad | 'nueva' | null>(null)
  const [estado, setEstado] = useState<'activas' | 'vendida' | 'todas'>('activas')
  const [tipo, setTipo] = useState<'' | 'usado' | '0km'>('')
  const [carroceria, setCarroceria] = useState('')
  const [buscar, setBuscar] = useState('')
  const [consultas, setConsultas] = useState<Map<string, Consulta>>(new Map())
  const [sinConsultas, setSinConsultas] = useState(false)
  const [tienda, setTienda] = useState(false)
  const [datosTienda, setDatosTienda] = useState<{ slug: string; mostrar_precios: boolean } | null>(null)
  // Estadísticas de la tienda (últimos 30 días). Si todavía no está la migración, el stock funciona igual sin ellas.
  const [vistas, setVistas] = useState<Map<string, Vistas> | null>(null)
  const [busquedas, setBusquedas] = useState<Busqueda[]>([])
  const [rend, setRend] = useState<Unidad | null>(null)

  const cargar = useCallback(async () => {
    try {
      const [filas, perfil, cons, ag] = await Promise.all([
        todo<Unidad>((a, b) => db.from('unidades').select('*,unidad_fotos(id,ruta,orden)').order('creada_en', { ascending: false }).order('id').range(a, b) as unknown as PromiseLike<{ data: Unidad[] | null; error: { message: string } | null }>),
        db.from('perfiles').select('agencia_id').limit(1).single(),
        db.rpc('consultas_por_unidad'),
        db.from('agencias').select('slug,mostrar_precios').limit(1).single(),
      ])
      if (!ag.error) setDatosTienda(ag.data)
      if (perfil.error) throw new Error(perfil.error.message)
      if (cons.error) throw new Error(cons.error.message)
      setConsultas(new Map((cons.data as { unidad_id: string; total: number; abiertas: number }[]).map((c) => [c.unidad_id, { total: Number(c.total), abiertas: Number(c.abiertas) }])))
      setUnidades(filas)
      setAgenciaId(perfil.data.agencia_id as string)
      setError('')
      const [st, bu] = await Promise.all([db.rpc('stats_unidades', { p_dias: 30 }), db.rpc('busquedas_sin_resultado', { p_dias: 30 })])
      if (st.error) setVistas(null)
      else {
        setVistas(new Map((st.data as { unidad_id: string; catalogo: number; ficha: number; whatsapp: number }[]).map((x) => [x.unidad_id, { catalogo: Number(x.catalogo), ficha: Number(x.ficha), whatsapp: Number(x.whatsapp) }])))
        setBusquedas(bu.error ? [] : (bu.data as Busqueda[]).map((x) => ({ clave: x.clave, veces: Number(x.veces) })))
      }
    } catch (e) {
      setError((e as Error).message)
    }
  }, [db])

  useEffect(() => { void cargar() }, [cargar])

  if (error) return <div className="notice" role="alert">No pudimos cargar el stock: {error} <button className="btn sm" onClick={() => void cargar()}>Reintentar</button></div>
  if (!unidades) return <p className="sub">Cargando…</p>

  const q = buscar.trim().toLowerCase()
  const visibles = unidades.filter((u) =>
    (estado === 'todas' || (estado === 'vendida' ? u.estado === 'vendida' : u.estado !== 'vendida')) &&
    (!tipo || u.tipo === tipo) &&
    (!carroceria || (carroceria === 'sin' ? !u.carroceria : u.carroceria === carroceria)) &&
    (!sinConsultas || (u.estado !== 'vendida' && !consultas.get(u.id)?.total)) &&
    (!q || `${tituloUnidad(u)} ${nombreColor(u.color)} ${nombreCarroceria(u.carroceria)}`.toLowerCase().includes(q)))
  const activas = unidades.filter((u) => u.estado !== 'vendida').length
  const cantSinCategoria = unidades.filter((u) => u.estado !== 'vendida' && !u.carroceria).length
  const cantSin = unidades.filter((u) => u.estado !== 'vendida' && !consultas.get(u.id)?.total).length

  return (
    <>
      <div className="fila">
        <div>
          <h1>Stock</h1>
          <p className="sub">{activas} {activas === 1 ? 'unidad' : 'unidades'} en venta</p>
        </div>
        <div className="acciones">
          {esGerente && <button className="btn" onClick={() => setTienda(true)}>Mi tienda</button>}
          <button className="btn p" onClick={() => setAbierta('nueva')}>+ Nueva unidad</button>
        </div>
      </div>

      {mensaje && <div className="notice" role="status">{mensaje}</div>}

      {vistas && <ResumenTienda unidades={unidades} vistas={vistas} busquedas={busquedas} />}

      <div className="chips">
        {([['activas', 'En venta'], ['vendida', 'Vendidas'], ['todas', 'Todas']] as const).map(([k, n]) => (
          <button key={k} type="button" className="chip" aria-pressed={estado === k} onClick={() => setEstado(k)}>{n}</button>
        ))}
        {([['', 'Todos los tipos'], ['usado', 'Usados'], ['0km', '0 km']] as const).map(([k, n]) => (
          <button key={k} type="button" className="chip" aria-pressed={tipo === k} onClick={() => setTipo(k)}>{n}</button>
        ))}
        <select aria-label="Carrocería" value={carroceria} onChange={(e) => setCarroceria(e.target.value)}>
          <option value="">Todas las carrocerías</option>
          {CARROCERIAS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          {cantSinCategoria > 0 && <option value="sin">Sin categoría ({cantSinCategoria})</option>}
        </select>
        <button type="button" className="chip" aria-pressed={sinConsultas} onClick={() => setSinConsultas((x) => !x)}>Sin consultas ({cantSin})</button>
      </div>
      <input type="search" placeholder="Buscar marca, modelo, color…" aria-label="Buscar en el stock" value={buscar} onChange={(e) => setBuscar(e.target.value)} />

      {visibles.length === 0 && (
        <p className="sub">{unidades.length === 0 ? 'Todavía no cargaste ninguna unidad. Tocá "+ Nueva unidad".' : 'Ninguna unidad coincide con el filtro.'}</p>
      )}

      <div className="stock-lista">
        {visibles.map((u) => {
          const portada = fotosOrdenadas(u)[0]
          return (
            <div key={u.id} className="unidad-caja">
            <button type="button" className="box unidad" onClick={() => setAbierta(u)}>
              <span className="unidad-foto">
                {portada ? <img src={urlFoto(portada.ruta)} alt="" loading="lazy" /> : <span className="sub">Sin foto</span>}
              </span>
              <span className="unidad-datos">
                <b>{tituloUnidad(u)}</b>
                <span className="sub">
                  {[categoriaUnidad(u.carroceria, u.puertas), u.tipo === '0km' ? '0 km' : formatearKm(u.tipo, u.km), nombreColor(u.color), u.combustible, u.transmision].filter(Boolean).join(' · ')}
                </span>
                <span className="unidad-precio">{formatearPrecio(u.precio, u.moneda)}</span>
                <span className="chips">
                  <span className={`etiqueta ${u.estado}`}>{ESTADOS_UNIDAD.find(([k]) => k === u.estado)![1]}</span>
                  {u.publicada && <span className="etiqueta">En la tienda</span>}
                  {!u.carroceria && u.estado !== 'vendida' && <span className="etiqueta">Falta categoría</span>}
                  <span className="etiqueta">{diasEnStock(u.creada_en, u.vendida_en)} {diasEnStock(u.creada_en, u.vendida_en) === 1 ? 'día' : 'días'} {u.estado === 'vendida' ? 'hasta vender' : 'en stock'}</span>
                  {u.estado !== 'vendida' && !consultas.get(u.id)?.total && <span className="etiqueta">Sin consultas</span>}
                  {!!consultas.get(u.id)?.total && <span className="etiqueta">{consultas.get(u.id)!.total} {consultas.get(u.id)!.total === 1 ? 'consulta' : 'consultas'}</span>}
                </span>
              </span>
            </button>
            {vistas && (
              <button type="button" className="unidad-rend" onClick={() => setRend(u)}>
                <b>Rendimiento</b>
                <span>{textoRendimiento(u, vistas.get(u.id))}</span>
                <span aria-hidden="true">›</span>
              </button>
            )}
            </div>
          )
        })}
      </div>

      {rend && (
        <Rendimiento unidad={{ id: rend.id, titulo: tituloUnidad(rend) }} cerrar={() => setRend(null)} editar={() => { setAbierta(rend); setRend(null) }} />
      )}

      {tienda && <ConfigTienda cerrar={() => setTienda(false)} />}

      {abierta && (
        <FormularioUnidad
          unidad={abierta === 'nueva' ? null : abierta}
          agenciaId={agenciaId}
          esGerente={esGerente}
          tienda={datosTienda}
          cerrar={() => setAbierta(null)}
          guardado={(m) => { setAbierta(null); setMensaje(m); void cargar() }}
        />
      )}
    </>
  )
}

function textoRendimiento(u: Unidad, v: Vistas | undefined): string {
  if (u.estado === 'vendida') return 'ver historial'
  if (!u.publicada) return 'sin publicar en la tienda'
  if (!v || (!v.ficha && !v.whatsapp)) return 'sin visitas todavía'
  return `${v.ficha} ${v.ficha === 1 ? 'visita' : 'visitas'} · ${v.whatsapp} ${v.whatsapp === 1 ? 'clic' : 'clics'} · 30 días`
}

// Resumen de la tienda arriba del stock: cuánto se miró y qué buscaron sin encontrar.
function ResumenTienda({ unidades, vistas, busquedas }: { unidades: Unidad[]; vistas: Map<string, Vistas>; busquedas: Busqueda[] }) {
  const total = [...vistas.values()].reduce((a, v) => ({ ficha: a.ficha + v.ficha, whatsapp: a.whatsapp + v.whatsapp }), { ficha: 0, whatsapp: 0 })
  const masVista = unidades.filter((u) => vistas.get(u.id)?.ficha).sort((a, b) => vistas.get(b.id)!.ficha - vistas.get(a.id)!.ficha)[0]
  return (
    <details className="box resumen-tienda">
      <summary>
        <b>Tienda web · últimos 30 días</b>
        <span className="sub">{total.ficha} {total.ficha === 1 ? 'visita' : 'visitas'} a fichas · {total.whatsapp} {total.whatsapp === 1 ? 'clic' : 'clics'} en WhatsApp</span>
      </summary>
      {total.ficha === 0 && busquedas.length === 0 && <p className="sub">Todavía no hay visitas registradas. Aparecen cuando alguien abre tu tienda con el enlace de "Mi tienda".</p>}
      {masVista && <p>La más vista: <b>{tituloUnidad(masVista)}</b> ({vistas.get(masVista.id)!.ficha} {vistas.get(masVista.id)!.ficha === 1 ? 'visita' : 'visitas'}).</p>}
      {busquedas.length > 0 && (
        <>
          <div className="titulo">Lo que buscaron y no encontraron</div>
          {busquedas.map((b) => <div className="linea" key={b.clave}><span>{b.clave}</span><span className="sub">{b.veces} {b.veces === 1 ? 'vez' : 'veces'}</span></div>)}
          <p className="sub">Es demanda que hoy no tenés en stock.</p>
        </>
      )}
      <p className="sub">Tocá "Rendimiento" en cada unidad para ver el detalle.</p>
    </details>
  )
}

function FormularioUnidad({ unidad, agenciaId, esGerente, tienda, cerrar, guardado }: {
  unidad: Unidad | null
  agenciaId: string
  esGerente: boolean
  tienda: { slug: string; mostrar_precios: boolean } | null
  cerrar: () => void
  guardado: (mensaje: string) => void
}) {
  const db = supabase!
  const [f, setF] = useState<FormUnidad>(() => unidad ? {
    tipo: unidad.tipo, marca: unidad.marca, modelo: unidad.modelo, version: unidad.version, anio: String(unidad.anio),
    km: unidad.km === null ? '' : String(unidad.km), carroceria: unidad.carroceria ?? '', puertas: unidad.puertas ? String(unidad.puertas) : '', color: unidad.color, combustible: unidad.combustible ?? '',
    transmision: unidad.transmision ?? '', precio: unidad.precio === null ? '' : String(unidad.precio).replace('.', ','),
    moneda: unidad.moneda as 'USD' | 'ARS', descripcion: unidad.descripcion ?? '', estado: unidad.estado, publicada: unidad.publicada,
  } : FORM_VACIO)
  const [existentes, setExistentes] = useState<Foto[]>(() => (unidad ? fotosOrdenadas(unidad) : []))
  const [nuevas, setNuevas] = useState<{ blob: Blob; vista: string }[]>([])
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [interesados, setInteresados] = useState<{ id: string; cliente: string; etapa: string }[] | null>(null)
  const poner = (c: Partial<FormUnidad>) => setF((x) => ({ ...x, ...c }))

  useEffect(() => {
    if (!unidad) return
    let vigente = true
    void (async () => {
      // Los vendedores solo ven sus propios leads (lo decide la base).
      const [p, o] = await Promise.all([
        db.from('leads').select('id,etapa,clientes(nombre)').eq('unidad_id', unidad.id),
        db.from('lead_autos').select('lead_id').eq('unidad_id', unidad.id),
      ])
      const extra = [...new Set((o.data ?? []).map((x) => x.lead_id as string))]
      const q = extra.length ? await db.from('leads').select('id,etapa,clientes(nombre)').in('id', extra) : { data: [] }
      const todos = new Map<string, { id: string; cliente: string; etapa: string }>()
      for (const f of [...(p.data ?? []), ...(q.data ?? [])] as unknown as { id: string; etapa: string; clientes: { nombre: string } }[]) {
        todos.set(f.id, { id: f.id, cliente: f.clientes.nombre, etapa: f.etapa })
      }
      if (vigente) setInteresados([...todos.values()])
    })()
    return () => { vigente = false }
  }, [db, unidad])

  async function elegirFotos(archivos: FileList | null) {
    if (!archivos?.length) return
    const lugar = MAX_FOTOS - existentes.length - nuevas.length
    if (archivos.length > lugar) setAviso(`Entran como máximo ${MAX_FOTOS} fotos por unidad.`)
    else setAviso('')
    setOcupado(true)
    try {
      const listas: { blob: Blob; vista: string }[] = []
      for (const a of Array.from(archivos).slice(0, Math.max(lugar, 0))) {
        const blob = await comprimirFoto(a)
        listas.push({ blob, vista: URL.createObjectURL(blob) })
      }
      setNuevas((n) => [...n, ...listas])
    } catch (e) {
      setAviso((e as Error).message)
    }
    setOcupado(false)
  }

  async function quitarExistente(foto: Foto) {
    if (!window.confirm('¿Quitar esta foto?')) return
    await db.storage.from(BUCKET).remove([foto.ruta])
    const { error } = await db.from('unidad_fotos').delete().eq('id', foto.id)
    if (error) return setAviso(error.message)
    setExistentes((x) => x.filter((y) => y.id !== foto.id))
  }

  async function hacerPortada(foto: Foto) {
    const orden = Math.min(...existentes.map((x) => x.orden)) - 1
    const { error } = await db.from('unidad_fotos').update({ orden }).eq('id', foto.id)
    if (error) return setAviso(error.message)
    setExistentes((x) => x.map((y) => (y.id === foto.id ? { ...y, orden } : y)).sort((a, b) => a.orden - b.orden))
  }

  async function guardar() {
    const problema = validarUnidad(f)
    if (problema) return setAviso(problema)
    setOcupado(true)
    setAviso('')
    const id = unidad?.id ?? crypto.randomUUID()
    const { error } = unidad
      ? await db.from('unidades').update(filaDeForm(f)).eq('id', id)
      : await db.from('unidades').insert({ id, agencia_id: agenciaId, ...filaDeForm(f) })
    if (error) { setOcupado(false); return setAviso(error.message) }

    let fallaron = 0
    let orden = existentes.length ? Math.max(...existentes.map((x) => x.orden)) + 1 : 0
    for (const n of nuevas) {
      const ruta = `${agenciaId}/${id}/${crypto.randomUUID()}.jpg`
      const subida = await db.storage.from(BUCKET).upload(ruta, n.blob, { contentType: 'image/jpeg' })
      const fila = subida.error ? null : await db.from('unidad_fotos').insert({ agencia_id: agenciaId, unidad_id: id, ruta, orden: orden++ })
      if (subida.error || fila?.error) fallaron++
    }
    setOcupado(false)
    guardado(fallaron
      ? `Unidad guardada, pero no se pudieron subir ${fallaron} foto(s). Abrila y probá de nuevo.`
      : unidad ? 'Cambios guardados.' : 'Unidad cargada.')
  }

  async function borrar() {
    if (!unidad || !window.confirm(`¿Borrar ${tituloUnidad(unidad)}? Se borran también sus fotos y no se puede deshacer.`)) return
    setOcupado(true)
    if (existentes.length) await db.storage.from(BUCKET).remove(existentes.map((x) => x.ruta))
    const { error } = await db.from('unidades').delete().eq('id', unidad.id)
    setOcupado(false)
    if (error) return setAviso(error.message)
    guardado('Unidad borrada.')
  }

  return (
    <div className="fondo">
      <div className="hoja" role="dialog" aria-modal="true" aria-label={unidad ? 'Editar unidad' : 'Nueva unidad'}>
        <div className="fila">
          <h1>{unidad ? 'Editar unidad' : 'Nueva unidad'}</h1>
          <button className="btn sm" type="button" onClick={cerrar}>Cerrar</button>
        </div>

        <div className="grilla">
          {TIPOS.map(([k, n]) => (
            <button type="button" key={k} className="pick" aria-pressed={f.tipo === k} onClick={() => poner({ tipo: k })}>{n}</button>
          ))}
        </div>

        <div className="f">
          <label>Marca<input list="marcas-stock" value={f.marca} onChange={(e) => poner({ marca: e.target.value })} autoComplete="off" /></label>
          <datalist id="marcas-stock">{MARCAS.map((m) => <option key={m} value={m} />)}</datalist>
          <label>Modelo<input value={f.modelo} onChange={(e) => poner({ modelo: e.target.value })} autoComplete="off" /></label>
          <label>Versión<input value={f.version} onChange={(e) => poner({ version: e.target.value })} autoComplete="off" placeholder="Ej. XEI 2.0 CVT" /></label>
          <div className="grilla">
            <label>Año<input type="number" min={1980} max={2035} value={f.anio} onChange={(e) => poner({ anio: e.target.value })} /></label>
            {f.tipo === 'usado' && (
              <label>Kilómetros<input inputMode="numeric" value={f.km} onChange={(e) => poner({ km: e.target.value })} placeholder="45000" /></label>
            )}
          </div>
        </div>

        <div className="titulo">Carrocería</div>
        <div className="chips" role="group" aria-label="Carrocería">
          {CARROCERIAS.map(([k, n]) => (
            <button type="button" key={k} className="chip" aria-pressed={f.carroceria === k} onClick={() => poner({ carroceria: k })}>{n}</button>
          ))}
        </div>
        <div className="f">
          <label>Puertas (opcional)
            <select value={f.puertas} onChange={(e) => poner({ puertas: e.target.value })}>
              <option value="">—</option>{PUERTAS.map((n) => <option key={n} value={n}>{n} puertas</option>)}
            </select>
          </label>
        </div>

        <div className="titulo">Color</div>
        <div className="colores" role="radiogroup" aria-label="Color">
          {COLORES.map(([k, n, hex]) => (
            <button type="button" key={k} role="radio" aria-checked={f.color === k} className="color" onClick={() => poner({ color: k })}>
              <span className="muestra" style={{ background: hex }} />{n}
            </button>
          ))}
        </div>

        <div className="f">
          <div className="grilla">
            <label>Combustible
              <select value={f.combustible} onChange={(e) => poner({ combustible: e.target.value })}>
                <option value="">—</option>{COMBUSTIBLES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>Transmisión
              <select value={f.transmision} onChange={(e) => poner({ transmision: e.target.value })}>
                <option value="">—</option>{TRANSMISIONES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
          </div>
          <div className="grilla">
            <label>Precio (opcional)<input inputMode="numeric" value={f.precio} onChange={(e) => poner({ precio: e.target.value })} placeholder="15000" /></label>
            <label>Moneda
              <select value={f.moneda} onChange={(e) => poner({ moneda: e.target.value as 'USD' | 'ARS' })}>
                <option value="USD">Dólares (USD)</option><option value="ARS">Pesos ($)</option>
              </select>
            </label>
          </div>
          <label>Descripción (opcional)<textarea rows={3} value={f.descripcion} onChange={(e) => poner({ descripcion: e.target.value })} placeholder="Equipamiento, estado, service al día…" /></label>
        </div>

        <div className="titulo">Fotos ({existentes.length + nuevas.length}/{MAX_FOTOS})</div>
        <div className="fotos">
          {existentes.map((x, i) => (
            <div className="foto" key={x.id}>
              <img src={urlFoto(x.ruta)} alt="" />
              {i === 0 ? <span className="etiqueta portada">Portada</span> : <button type="button" className="btn sm" onClick={() => void hacerPortada(x)}>Portada</button>}
              <button type="button" className="btn sm" aria-label="Quitar foto" onClick={() => void quitarExistente(x)}>✕</button>
            </div>
          ))}
          {nuevas.map((x, i) => (
            <div className="foto" key={x.vista}>
              <img src={x.vista} alt="" />
              {!existentes.length && i === 0 && <span className="etiqueta portada">Portada</span>}
              <button type="button" className="btn sm" aria-label="Quitar foto" onClick={() => setNuevas((n) => n.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
        </div>
        {existentes.length + nuevas.length < MAX_FOTOS && (
          <label className="btn subir">
            + Agregar fotos
            <input type="file" accept="image/*" multiple hidden disabled={ocupado} onChange={(e) => { void elegirFotos(e.target.files); e.target.value = '' }} />
          </label>
        )}

        {unidad && unidad.estado !== 'vendida' && (
          <>
            <a className="btn" target="_blank" rel="noopener"
              href={enlaceCompartir(mensajeCompartir(unidad, unidad.publicada && tienda ? `${window.location.origin}${rutaTienda(tienda.slug, unidad.id)}` : null, tienda?.mostrar_precios ?? true))}>
              Compartir por WhatsApp
            </a>
            {!unidad.publicada && <p className="sub">La unidad no está publicada en la tienda: el mensaje va sin enlace. Para incluirlo, tildá "Publicar en la tienda web" y guardá.</p>}
          </>
        )}

        {unidad && interesados && (
          <>
            <div className="titulo">Interesados ({interesados.length})</div>
            {interesados.length === 0 && <p className="sub">Nadie preguntó por esta unidad todavía.</p>}
            {interesados.map((i) => (
              <div className="linea" key={i.id}><span>{i.cliente}</span><span className="sub">{ETAPAS.find(([k]) => k === i.etapa)?.[1] ?? i.etapa}</span></div>
            ))}
            {!esGerente && <p className="sub">Ves solo tus propios leads.</p>}
          </>
        )}

        {unidad && (
          <>
            <div className="titulo">Estado</div>
            <div className="grilla tres">
              {ESTADOS_UNIDAD.map(([k, n]) => (
                <button type="button" key={k} className="pick" aria-pressed={f.estado === k} onClick={() => poner({ estado: k })}>{n}</button>
              ))}
            </div>
          </>
        )}
        <label className="chk">
          <input type="checkbox" checked={f.publicada} onChange={(e) => poner({ publicada: e.target.checked })} /> Publicar en la tienda web
        </label>

        {aviso && <div className="notice" role="alert">{aviso}</div>}
        <div className="pie-fijo">
          <button className="btn p big" onClick={() => void guardar()} disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
          {unidad && esGerente && <button className="btn sm borrar" type="button" onClick={() => void borrar()} disabled={ocupado}>Borrar unidad</button>}
        </div>
      </div>
    </div>
  )
}
