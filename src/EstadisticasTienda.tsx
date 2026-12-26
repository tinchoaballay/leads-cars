import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import Rendimiento from './Rendimiento'

export type UnidadStats = { id: string; titulo: string; publicada: boolean; estado: 'disponible' | 'reservada' | 'vendida' }
type Vistas = { catalogo: number; ficha: number; whatsapp: number }
type Busqueda = { clave: string; veces: number }

const DIAS = [7, 30, 90] as const
const DE_A = 10 // filas que se muestran de entrada en cada lista

// Pantalla propia con todo lo que pasó en la tienda web: totales, unidades más vistas, publicadas sin visitas y búsquedas sin resultado.
export default function EstadisticasTienda({ unidades, volver, editar }: { unidades: UnidadStats[]; volver: () => void; editar: (id: string) => void }) {
  const [dias, setDias] = useState<(typeof DIAS)[number]>(30)
  const [vistas, setVistas] = useState<Map<string, Vistas> | null>(null)
  const [busquedas, setBusquedas] = useState<Busqueda[]>([])
  const [error, setError] = useState('')
  const [rend, setRend] = useState<UnidadStats | null>(null)
  const [verVistas, setVerVistas] = useState(DE_A)
  const [verSin, setVerSin] = useState(DE_A)
  const [verBusq, setVerBusq] = useState(DE_A)

  useEffect(() => {
    let vigente = true
    setVistas(null)
    void Promise.all([supabase!.rpc('stats_unidades', { p_dias: dias }), supabase!.rpc('busquedas_sin_resultado', { p_dias: dias, p_limite: 50 })]).then(([st, bu]) => {
      if (!vigente) return
      if (st.error) return setError(st.error.message)
      setError('')
      setVistas(new Map((st.data as { unidad_id: string; catalogo: number; ficha: number; whatsapp: number }[]).map((x) => [x.unidad_id, { catalogo: Number(x.catalogo), ficha: Number(x.ficha), whatsapp: Number(x.whatsapp) }])))
      setBusquedas(bu.error ? [] : (bu.data as Busqueda[]).map((x) => ({ clave: x.clave, veces: Number(x.veces) })))
    })
    return () => { vigente = false }
  }, [dias])

  const total = vistas ? [...vistas.values()].reduce((a, v) => ({ catalogo: a.catalogo + v.catalogo, ficha: a.ficha + v.ficha, whatsapp: a.whatsapp + v.whatsapp }), { catalogo: 0, ficha: 0, whatsapp: 0 }) : null
  const masVistas = vistas ? unidades.filter((u) => (vistas.get(u.id)?.ficha ?? 0) > 0).sort((a, b) => vistas.get(b.id)!.ficha - vistas.get(a.id)!.ficha) : []
  const sinVisitas = vistas ? unidades.filter((u) => u.publicada && u.estado !== 'vendida' && !vistas.get(u.id)?.ficha) : []
  const maxBusq = Math.max(1, ...busquedas.map((b) => b.veces))
  const n = (x: number, uno: string, varios: string) => `${x} ${x === 1 ? uno : varios}`

  return (
    <>
      <button type="button" className="btn sm" onClick={volver}>← Volver al stock</button>
      <div>
        <h1>Estadísticas de la tienda</h1>
        <p className="sub">Qué pasó con tus unidades en la tienda web.</p>
      </div>

      <div className="chips" role="group" aria-label="Período">
        {DIAS.map((d) => <button key={d} type="button" className="chip" aria-pressed={dias === d} onClick={() => { setDias(d); setVerVistas(DE_A); setVerSin(DE_A); setVerBusq(DE_A) }}>Últimos {d} días</button>)}
      </div>

      {error && <div className="notice" role="alert">No pudimos cargar las estadísticas: {error}</div>}
      {!error && !vistas && <p className="sub">Cargando…</p>}

      {vistas && total && (
        <>
          <div className="rend-tiles tres">
            <div className="rend-tile"><span className="sub">Visitas a fichas</span><b>{total.ficha}</b></div>
            <div className="rend-tile"><span className="sub">Apariciones en el catálogo</span><b>{total.catalogo}</b></div>
            <div className="rend-tile"><span className="sub">Clics en WhatsApp</span><b>{total.whatsapp}</b></div>
          </div>
          {total.ficha === 0 && total.catalogo === 0 && <p className="sub">Todavía no hay visitas en este período. Aparecen cuando alguien abre tu tienda con el enlace de "Mi tienda".</p>}

          <div className="titulo">Unidades más vistas</div>
          {masVistas.length === 0 && <p className="sub">Ninguna unidad tuvo visitas en este período.</p>}
          {masVistas.slice(0, verVistas).map((u) => (
            <button type="button" key={u.id} className="stat-fila" onClick={() => setRend(u)}>
              <span><b>{u.titulo}</b></span>
              <span className="sub">{n(vistas.get(u.id)!.ficha, 'visita', 'visitas')} · {n(vistas.get(u.id)!.whatsapp, 'clic', 'clics')}</span>
              <span aria-hidden="true">›</span>
            </button>
          ))}
          {masVistas.length > verVistas && <button type="button" className="link" onClick={() => setVerVistas((x) => x + DE_A)}>Ver más ({masVistas.length - verVistas})</button>}

          <div className="titulo">Publicadas sin visitas</div>
          {sinVisitas.length === 0 && <p className="sub">Todas las unidades publicadas tuvieron al menos una visita.</p>}
          {sinVisitas.slice(0, verSin).map((u) => (
            <button type="button" key={u.id} className="stat-fila" onClick={() => setRend(u)}>
              <span><b>{u.titulo}</b></span>
              <span className="sub">0 visitas</span>
              <span aria-hidden="true">›</span>
            </button>
          ))}
          {sinVisitas.length > verSin && <button type="button" className="link" onClick={() => setVerSin((x) => x + DE_A)}>Ver más ({sinVisitas.length - verSin})</button>}
          {sinVisitas.length > 0 && <p className="sub">Revisá fotos, precio y descripción: nadie las abrió.</p>}

          <div className="titulo">Lo que buscaron y no encontraron</div>
          {busquedas.length === 0 && <p className="sub">Nadie buscó algo que no tengas en este período.</p>}
          {busquedas.slice(0, verBusq).map((b) => (
            <div className="stat-busq" key={b.clave}>
              <span>{b.clave}</span>
              <span className="sub">{n(b.veces, 'vez', 'veces')}</span>
              <i style={{ width: `${(b.veces / maxBusq) * 100}%` }} aria-hidden="true" />
            </div>
          ))}
          {busquedas.length > verBusq && <button type="button" className="link" onClick={() => setVerBusq((x) => x + DE_A)}>Ver más ({busquedas.length - verBusq})</button>}
          {busquedas.length > 0 && <p className="sub">Es demanda que hoy no tenés en stock: pensá en conseguir esas unidades.</p>}
        </>
      )}

      {rend && <Rendimiento unidad={{ id: rend.id, titulo: rend.titulo }} cerrar={() => setRend(null)} editar={() => { setRend(null); editar(rend.id) }} />}
    </>
  )
}
