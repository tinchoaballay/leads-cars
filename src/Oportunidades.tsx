import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { describirInteres, type Interes } from './dominio/intereses'
import { categoriaUnidad, formatearKm, formatearPrecio, tituloUnidad } from './dominio/unidades'
import { enlaceCompartir, mensajeCompartir, rutaTienda } from './dominio/tienda'

type Oportunidad = { id: string; lead_id: string; unidad_id: string; interes_id: string | null; creada_en: string }
type UnidadFila = {
  id: string; marca: string; modelo: string; version: string; anio: number; tipo: string; km: number | null
  carroceria: string | null; puertas: number | null; precio: number | null; moneda: string; publicada: boolean; estado: string
}
type LeadMin = { id: string; etapa: string; cliente: string; telefono: string }

const MAX_VISIBLES = 3

// "Entró una unidad que le puede interesar a…": avisos de unidades nuevas que encajan con lo que busca un lead abierto.
export default function Oportunidades({ leads, abrir }: { leads: LeadMin[]; abrir: (leadId: string) => void }) {
  const db = supabase!
  const [filas, setFilas] = useState<{ o: Oportunidad; u: UnidadFila; i: Interes | null }[]>([])
  const [tienda, setTienda] = useState<{ slug: string; mostrar_precios: boolean } | null>(null)
  const [todas, setTodas] = useState(false)
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    const [o, ag] = await Promise.all([
      db.from('oportunidades').select('id,lead_id,unidad_id,interes_id,creada_en').eq('estado', 'pendiente').order('creada_en', { ascending: false }),
      db.from('agencias').select('slug,mostrar_precios').limit(1).single(),
    ])
    if (o.error) return setAviso(o.error.message)
    if (!ag.error) setTienda(ag.data)
    const ops = o.data as Oportunidad[]
    if (!ops.length) return setFilas([])
    const [u, i] = await Promise.all([
      db.from('unidades').select('id,marca,modelo,version,anio,tipo,km,carroceria,puertas,precio,moneda,publicada,estado').in('id', [...new Set(ops.map((x) => x.unidad_id))]),
      db.from('lead_intereses').select('id,carroceria,anio_desde,anio_hasta,puertas,tipo,marca,transmision,combustible').in('id', ops.map((x) => x.interes_id).filter(Boolean) as string[]),
    ])
    const unidades = new Map((u.data as UnidadFila[] ?? []).map((x) => [x.id, x]))
    const intereses = new Map((i.data as Interes[] ?? []).map((x) => [x.id, x]))
    setFilas(ops.flatMap((op) => {
      const un = unidades.get(op.unidad_id)
      return un && un.estado === 'disponible' ? [{ o: op, u: un, i: op.interes_id ? intereses.get(op.interes_id) ?? null : null }] : []
    }))
  }, [db])

  useEffect(() => { void cargar() }, [cargar, leads])

  async function resolver(id: string, estado: 'trabajada' | 'descartada') {
    const { error } = await db.from('oportunidades').update({ estado }).eq('id', id)
    if (error) return setAviso(error.message)
    await cargar()
  }

  const porLead = new Map(leads.map((l) => [l.id, l]))
  // Solo leads que siguen abiertos y que este usuario puede ver.
  const visibles = filas.filter(({ o }) => {
    const l = porLead.get(o.lead_id)
    return l && l.etapa !== 'ganado' && l.etapa !== 'perdido'
  })
  if (!visibles.length && !aviso) return null
  const mostradas = todas ? visibles : visibles.slice(0, MAX_VISIBLES)

  return (
    <section className="box oportunidades" aria-label="Oportunidades">
      <b>Oportunidades ({visibles.length})</b>
      <p className="sub">Entraron unidades que encajan con lo que buscan estos clientes.</p>
      {aviso && <div className="notice" role="alert">{aviso}</div>}
      {mostradas.map(({ o, u, i }) => {
        const lead = porLead.get(o.lead_id)!
        const enlace = u.publicada && tienda ? `${window.location.origin}${rutaTienda(tienda.slug, u.id)}` : null
        return (
          <div className="oportunidad" key={o.id}>
            <div>
              <b>{lead.cliente}</b>
              <span className="sub"> · busca {i ? describirInteres(i) : 'algo así'}</span>
            </div>
            <div>
              {tituloUnidad(u)}
              <span className="sub"> · {[categoriaUnidad(u.carroceria, u.puertas), formatearKm(u.tipo, u.km), tienda?.mostrar_precios === false ? '' : formatearPrecio(u.precio, u.moneda)].filter(Boolean).join(' · ')}</span>
            </div>
            <div className="acciones">
              <a className="btn sm p" target="_blank" rel="noopener"
                href={enlaceCompartir(mensajeCompartir(u, enlace, tienda?.mostrar_precios ?? true), lead.telefono)}
                onClick={() => void resolver(o.id, 'trabajada')}>Enviar por WhatsApp</a>
              <button type="button" className="btn sm" onClick={() => abrir(o.lead_id)}>Ver ficha</button>
              <button type="button" className="btn sm" onClick={() => void resolver(o.id, 'descartada')}>Descartar</button>
            </div>
          </div>
        )
      })}
      {visibles.length > MAX_VISIBLES && (
        <button type="button" className="link" onClick={() => setTodas((x) => !x)}>{todas ? 'Ver menos' : `Ver las ${visibles.length}`}</button>
      )}
    </section>
  )
}
