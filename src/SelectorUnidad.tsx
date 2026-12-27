import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from './supabase'
import { todo } from './todo'
import { urlFoto } from './fotos'
import {
  categoriaUnidad, ESTADOS_UNIDAD, formatearKm, formatearPrecio, tituloUnidad, type EstadoUnidad,
} from './dominio/unidades'

type Fila = {
  id: string; tipo: 'usado' | '0km'; marca: string; modelo: string; version: string; anio: number; km: number | null; carroceria: string | null; puertas: number | null; cilindrada: number | null; tipo_vehiculo: 'auto' | 'moto'
  precio: number | null; moneda: string; estado: EstadoUnidad; unidad_fotos: { ruta: string; orden: number }[]
}
export type UnidadElegida = Pick<Fila, 'id' | 'marca' | 'modelo' | 'version' | 'anio'>

// Hoja para elegir una unidad del stock (las vendidas no se ofrecen).
export default function SelectorUnidad({ elegir, cerrar }: { elegir: (u: UnidadElegida) => void; cerrar: () => void }) {
  const db = supabase!
  const [filas, setFilas] = useState<Fila[] | null>(null)
  const [error, setError] = useState('')
  const [buscar, setBuscar] = useState('')

  useEffect(() => {
    todo<Fila>((a, b) => db.from('unidades').select('id,tipo,tipo_vehiculo,marca,modelo,version,anio,km,carroceria,puertas,cilindrada,precio,moneda,estado,unidad_fotos(ruta,orden)')
      .neq('estado', 'vendida').order('creada_en', { ascending: false }).order('id').range(a, b) as unknown as PromiseLike<{ data: Fila[] | null; error: { message: string } | null }>)
      .then(setFilas).catch((e: Error) => setError(e.message))
  }, [db])

  const q = buscar.trim().toLowerCase()
  const visibles = (filas ?? []).filter((u) => !q || `${tituloUnidad(u)} ${categoriaUnidad(u.carroceria, u.puertas, u.cilindrada)}`.toLowerCase().includes(q))

  return createPortal(
    <div className="fondo" style={{ zIndex: 30 }}>
      <div className="hoja" role="dialog" aria-modal="true" aria-label="Elegir del stock">
        <div className="fila">
          <h1>Elegir del stock</h1>
          <button className="btn sm" type="button" onClick={cerrar}>Cerrar</button>
        </div>
        <input type="search" autoFocus placeholder="Buscar marca, modelo…" aria-label="Buscar unidad" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        {error && <div className="notice" role="alert">{error}</div>}
        {!filas && !error && <p className="sub">Cargando…</p>}
        {filas && visibles.length === 0 && <p className="sub">{filas.length === 0 ? 'No hay unidades en stock. Podés escribir el vehículo a mano.' : 'Ninguna unidad coincide.'}</p>}
        <div className="stock-lista">
          {visibles.map((u) => {
            const portada = [...u.unidad_fotos].sort((a, b) => a.orden - b.orden)[0]
            return (
              <button type="button" key={u.id} className="box unidad" onClick={() => elegir(u)}>
                <span className="unidad-foto">{portada ? <img src={urlFoto(portada.ruta)} alt="" loading="lazy" /> : <span className="sub">Sin foto</span>}</span>
                <span className="unidad-datos">
                  <b>{tituloUnidad(u)}</b>
                  <span className="sub">{[categoriaUnidad(u.carroceria, u.puertas, u.cilindrada), formatearKm(u.tipo, u.km)].filter(Boolean).join(' · ')}</span>
                  <span className="unidad-precio">{formatearPrecio(u.precio, u.moneda)}</span>
                  <span className="chips"><span className={`etiqueta ${u.estado}`}>{ESTADOS_UNIDAD.find(([k]) => k === u.estado)![1]}</span></span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>,
    document.body,
  )
}
