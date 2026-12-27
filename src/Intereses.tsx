import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import {
  describirInteres, estaVacio, filaDeInteres, INTERES_VACIO, TRANSMISIONES, validarInteres,
  type FormInteres, type Interes,
} from './dominio/intereses'
import { categoriaUnidad, categoriasDe, combustiblesDe, formatearKm, formatearPrecio, marcasDe, PUERTAS, tituloUnidad, TIPOS_VEHICULO, type TipoVehiculo } from './dominio/unidades'
import { enlaceCompartir, mensajeCompartir, rutaTienda } from './dominio/tienda'

// Campos de "qué busca". Los usan Nuevo lead (dentro de un plegable) y la ficha.
export function FormularioInteres({ valor, cambiar }: { valor: FormInteres; cambiar: (f: FormInteres) => void }) {
  const poner = (c: Partial<FormInteres>) => cambiar({ ...valor, ...c })
  const moto = valor.tipo_vehiculo === 'moto'
  // Al cambiar entre auto y moto se borra lo que ya no corresponde.
  const cambiarVehiculo = (t: TipoVehiculo) => t === valor.tipo_vehiculo ? undefined
    : cambiar({ ...valor, tipo_vehiculo: t, carrocerias: [], puertas: '', cilindrada_desde: '', cilindrada_hasta: '', marca: '', combustible: combustiblesDe(t).includes(valor.combustible) ? valor.combustible : '' })
  return (
    <div className="f">
      <div className="chips" role="group" aria-label="Tipo de vehículo">
        {TIPOS_VEHICULO.map(([k, n]) => (
          <button type="button" key={k} className="chip" aria-pressed={valor.tipo_vehiculo === k} onClick={() => cambiarVehiculo(k)}>{n}</button>
        ))}
      </div>
      <div className="titulo">{moto ? 'Categoría' : 'Carrocería'} <span className="sub">(podés elegir varias)</span></div>
      <div className="chips" role="group" aria-label={moto ? 'Categoría' : 'Carrocería'}>
        {categoriasDe(valor.tipo_vehiculo).map(([k, n]) => (
          <button type="button" key={k} className="chip" aria-pressed={valor.carrocerias.includes(k)}
            onClick={() => poner({ carrocerias: valor.carrocerias.includes(k) ? valor.carrocerias.filter((x) => x !== k) : [...valor.carrocerias, k] })}>{n}</button>
        ))}
      </div>
      <div className="grilla">
        <label>Año desde<input type="number" min={1980} max={2035} inputMode="numeric" value={valor.anio_desde} onChange={(e) => poner({ anio_desde: e.target.value })} placeholder="2016" /></label>
        <label>Año hasta<input type="number" min={1980} max={2035} inputMode="numeric" value={valor.anio_hasta} onChange={(e) => poner({ anio_hasta: e.target.value })} placeholder="2020" /></label>
      </div>
      {moto && (
        <div className="grilla">
          <label>Cilindrada desde (cc)<input inputMode="numeric" value={valor.cilindrada_desde} onChange={(e) => poner({ cilindrada_desde: e.target.value })} placeholder="150" /></label>
          <label>Cilindrada hasta (cc)<input inputMode="numeric" value={valor.cilindrada_hasta} onChange={(e) => poner({ cilindrada_hasta: e.target.value })} placeholder="300" /></label>
        </div>
      )}
      <div className="chips" role="group" aria-label="Tipo">
        {([['usado', 'Usado'], ['0km', '0 km']] as const).map(([k, n]) => (
          <button type="button" key={k} className="chip" aria-pressed={valor.tipo === k} onClick={() => poner({ tipo: valor.tipo === k ? '' : k })}>{n}</button>
        ))}
      </div>
      <details>
        <summary>Más filtros</summary>
        <div className="f">
          {!moto && (
            <label>Puertas
              <select value={valor.puertas} onChange={(e) => poner({ puertas: e.target.value })}>
                <option value="">Da igual</option>{PUERTAS.map((n) => <option key={n} value={n}>{n} puertas</option>)}
              </select>
            </label>
          )}
          <label>Marca<input list="marcas-interes" value={valor.marca} onChange={(e) => poner({ marca: e.target.value })} autoComplete="off" placeholder="Da igual" /></label>
          <datalist id="marcas-interes">{marcasDe(valor.tipo_vehiculo).map((m) => <option key={m} value={m} />)}</datalist>
          <div className="grilla">
            <label>Transmisión
              <select value={valor.transmision} onChange={(e) => poner({ transmision: e.target.value })}>
                <option value="">Da igual</option>{TRANSMISIONES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label>Combustible
              <select value={valor.combustible} onChange={(e) => poner({ combustible: e.target.value })}>
                <option value="">Da igual</option>{combustiblesDe(valor.tipo_vehiculo).map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
          </div>
        </div>
      </details>
    </div>
  )
}

type UnidadFila = {
  id: string; marca: string; modelo: string; version: string; anio: number; tipo: string; km: number | null
  carroceria: string | null; puertas: number | null; cilindrada: number | null; precio: number | null; moneda: string; publicada: boolean
}

// Sección de la ficha: lo que busca el lead y las unidades del stock que ya le encajan.
export function QueBusca({ leadId, telefono, tienda, cerrado }: {
  leadId: string; telefono: string; tienda: { slug: string; mostrar_precios: boolean } | null; cerrado: boolean
}) {
  const db = supabase!
  const [intereses, setIntereses] = useState<Interes[] | null>(null)
  const [unidades, setUnidades] = useState<UnidadFila[]>([])
  const [form, setForm] = useState<FormInteres>(INTERES_VACIO)
  const [agregando, setAgregando] = useState(false)
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    const [i, u] = await Promise.all([
      db.from('lead_intereses').select('id,tipo_vehiculo,carrocerias,anio_desde,anio_hasta,puertas,cilindrada_desde,cilindrada_hasta,tipo,marca,transmision,combustible').eq('lead_id', leadId).order('creada_en'),
      db.rpc('unidades_para_lead', { p_lead: leadId }),
    ])
    if (i.error) return setAviso(i.error.message)
    setIntereses(i.data as Interes[])
    const ids = ((u.data ?? []) as { unidad_id: string }[]).map((x) => x.unidad_id)
    if (!ids.length) return setUnidades([])
    const { data } = await db.from('unidades').select('id,marca,modelo,version,anio,tipo,km,carroceria,puertas,cilindrada,precio,moneda,publicada').in('id', ids)
    setUnidades((data ?? []) as UnidadFila[])
  }, [db, leadId])

  useEffect(() => { void cargar() }, [cargar])

  async function guardar() {
    const problema = validarInteres(form)
    if (problema) return setAviso(problema)
    setAviso('')
    const { error } = await db.from('lead_intereses').insert({ lead_id: leadId, ...filaDeInteres(form) })
    if (error) return setAviso(error.message)
    setForm(INTERES_VACIO)
    setAgregando(false)
    await cargar()
  }

  async function quitar(id: string) {
    const { error } = await db.from('lead_intereses').delete().eq('id', id)
    if (error) return setAviso(error.message)
    await cargar()
  }

  if (!intereses) return null
  return (
    <>
      <div className="titulo">Qué busca</div>
      {intereses.length === 0 && !agregando && <p className="sub">Si todavía no sabe qué vehículo quiere, anotá lo que busca (por ejemplo un hatchback de 2016 a 2020 o una naked de 250 a 400 cc) y te avisamos cuando entre una unidad que le encaje.</p>}
      {intereses.map((i) => (
        <div className="linea" key={i.id}>
          <span>{describirInteres(i)}</span>
          <button type="button" className="btn sm" aria-label={`Quitar: ${describirInteres(i)}`} onClick={() => void quitar(i.id)}>✕</button>
        </div>
      ))}
      {aviso && <div className="notice" role="alert">{aviso}</div>}
      {agregando ? (
        <>
          <FormularioInteres valor={form} cambiar={setForm} />
          <div className="grilla">
            <button type="button" className="btn" onClick={() => { setAgregando(false); setForm(INTERES_VACIO); setAviso('') }}>Cancelar</button>
            <button type="button" className="btn p" disabled={estaVacio(form)} onClick={() => void guardar()}>Guardar</button>
          </div>
        </>
      ) : (
        <button type="button" className="link" onClick={() => setAgregando(true)}>+ Agregar lo que busca</button>
      )}

      {!cerrado && unidades.length > 0 && (
        <div className="notice">
          <b>Ya tenés {unidades.length} {unidades.length === 1 ? 'unidad que le encaja' : 'unidades que le encajan'}:</b>
          {unidades.map((u) => (
            <div className="linea" key={u.id}>
              <span>
                {tituloUnidad(u)}
                <span className="sub"> · {[categoriaUnidad(u.carroceria, u.puertas, u.cilindrada), formatearKm(u.tipo, u.km), tienda?.mostrar_precios === false ? '' : formatearPrecio(u.precio, u.moneda)].filter(Boolean).join(' · ')}</span>
              </span>
              <a className="btn sm" target="_blank" rel="noopener"
                href={enlaceCompartir(mensajeCompartir(u, u.publicada && tienda ? `${window.location.origin}${rutaTienda(tienda.slug, u.id)}` : null, tienda?.mostrar_precios ?? true), telefono)}>
                Enviar
              </a>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
