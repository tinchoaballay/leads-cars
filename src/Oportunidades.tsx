import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { describirInteres, type Interes } from './dominio/intereses'
import { categoriaUnidad, formatearKm, formatearPrecio, tituloUnidad } from './dominio/unidades'
import { enlaceCompartir, mensajeCompartir, rutaTienda } from './dominio/tienda'

type Oportunidad = { id: string; lead_id: string; unidad_id: string; interes_id: string | null; creada_en: string }
type UnidadFila = {
  id: string; marca: string; modelo: string; version: string; anio: number; tipo: string; km: number | null
  carroceria: string | null; puertas: number | null; cilindrada: number | null; precio: number | null; moneda: string; publicada: boolean; estado: string
}
type LeadMin = { id: string; etapa: string; cliente: string; telefono: string }

const MAX_VISIBLES = 3 // clientes
const UNIDADES_VISIBLES = 2 // por cliente

// "Entró una unidad que le puede interesar a…": avisos de unidades nuevas que encajan con lo que busca un lead abierto.
export default function Oportunidades({ leads, abrir, mostrar, cuenta }: {
  leads: LeadMin[]; abrir: (leadId: string) => void
  // Siempre está montado para contar, aunque se esté viendo otra pestaña; solo se dibuja en "Para hoy".
  mostrar: boolean; cuenta: (n: number) => void
}) {
  const db = supabase!
  const [filas, setFilas] = useState<{ o: Oportunidad; u: UnidadFila; i: Interes | null }[]>([])
  const [tienda, setTienda] = useState<{ slug: string; mostrar_precios: boolean } | null>(null)
  const [todas, setTodas] = useState(false)
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set())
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
      db.from('unidades').select('id,marca,modelo,version,anio,tipo,km,carroceria,puertas,cilindrada,precio,moneda,publicada,estado').in('id', [...new Set(ops.map((x) => x.unidad_id))]),
      db.from('lead_intereses').select('id,tipo_vehiculo,carrocerias,anio_desde,anio_hasta,puertas,cilindrada_desde,cilindrada_hasta,tipo,marca,transmision,combustible').in('id', ops.map((x) => x.interes_id).filter(Boolean) as string[]),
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
  // Solo leads que siguen abiertos y que este usuario puede ver; una tarjeta por cliente.
  const grupos: { lead: LeadMin; items: typeof filas }[] = []
  for (const f of filas) {
    const lead = porLead.get(f.o.lead_id)
    if (!lead || lead.etapa === 'ganado' || lead.etapa === 'perdido') continue
    const g = grupos.find((x) => x.lead.id === lead.id)
    if (g) g.items.push(f)
    else grupos.push({ lead, items: [f] })
  }
  const n = grupos.length
  useEffect(() => { cuenta(n) }, [n, cuenta])
  if (!mostrar || (!n && !aviso)) return null
  const mostradas = todas ? grupos : grupos.slice(0, MAX_VISIBLES)

  async function descartarTodas(ids: string[]) {
    const { error } = await db.from('oportunidades').update({ estado: 'descartada' }).in('id', ids)
    if (error) return setAviso(error.message)
    await cargar()
  }

  return (
    <section className="box oportunidades" aria-label="Oportunidades">
      <b className="op-titulo"><span className="insignia">{n}</span> {n === 1 ? 'Cliente con oportunidad' : 'Clientes con oportunidades'}</b>
      <p className="sub">Entraron unidades que encajan con lo que buscan.</p>
      {aviso && <div className="notice" role="alert">{aviso}</div>}
      {mostradas.map(({ lead, items }) => {
        const abierta = abiertas.has(lead.id)
        const lista = abierta ? items : items.slice(0, UNIDADES_VISIBLES)
        const interes = items.find((x) => x.i)?.i ?? null
        return (
          <div className="oportunidad" key={lead.id}>
            <div>
              <b>{lead.cliente}</b>
              <span className="sub"> · busca {interes ? describirInteres(interes) : 'algo así'}</span>
            </div>
            <div className="sub">{items.length === 1 ? '1 unidad le encaja:' : `${items.length} unidades le encajan:`}</div>
            {lista.map(({ o, u }) => {
              const enlace = u.publicada && tienda ? `${window.location.origin}${rutaTienda(tienda.slug, u.id)}` : null
              return (
                <div className="op-unidad" key={o.id}>
                  <span>
                    {tituloUnidad(u)}
                    <span className="sub"> · {[categoriaUnidad(u.carroceria, u.puertas, u.cilindrada), formatearKm(u.tipo, u.km), tienda?.mostrar_precios === false ? '' : formatearPrecio(u.precio, u.moneda)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <a className="btn sm p" target="_blank" rel="noopener"
                    href={enlaceCompartir(mensajeCompartir(u, enlace, tienda?.mostrar_precios ?? true), lead.telefono)}
                    onClick={() => void resolver(o.id, 'trabajada')}>Enviar</a>
                </div>
              )
            })}
            {items.length > UNIDADES_VISIBLES && (
              <button type="button" className="link" onClick={() => setAbiertas((a) => { const x = new Set(a); if (x.has(lead.id)) x.delete(lead.id); else x.add(lead.id); return x })}>
                {abierta ? 'Ver menos' : `Ver las ${items.length} unidades`}
              </button>
            )}
            <div className="acciones">
              <button type="button" className="btn sm" onClick={() => abrir(lead.id)}>Ver ficha</button>
              <button type="button" className="btn sm" onClick={() => void descartarTodas(items.map((x) => x.o.id))}>
                {items.length === 1 ? 'Descartar' : 'Descartar todas'}
              </button>
            </div>
          </div>
        )
      })}
      {n > MAX_VISIBLES && (
        <button type="button" className="link" onClick={() => setTodas((x) => !x)}>{todas ? 'Ver menos' : `Ver los ${n} clientes`}</button>
      )}
    </section>
  )
}
