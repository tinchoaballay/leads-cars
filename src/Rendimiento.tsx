import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { contactos, diagnosticar, variacion, type Rendimiento as Datos } from './dominio/estadisticas'

const DIAS = [7, 30, 90] as const

// Hoja con lo que pasó con una unidad en la tienda web: visitas, clics, consultas y qué conviene hacer.
export default function Rendimiento({ unidad, cerrar, editar }: { unidad: { id: string; titulo: string }; cerrar: () => void; editar: () => void }) {
  const [dias, setDias] = useState<(typeof DIAS)[number]>(30)
  const [datos, setDatos] = useState<Datos | null | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    let vigente = true
    setDatos(undefined)
    void supabase!.rpc('rendimiento_unidad', { p_unidad: unidad.id, p_dias: dias }).then(({ data, error: e }) => {
      if (!vigente) return
      if (e) return setError(e.message)
      setError('')
      setDatos(data as Datos | null)
    })
    return () => { vigente = false }
  }, [unidad.id, dias])

  const d = datos ? diagnosticar(datos) : null
  const c = datos ? contactos(datos) : 0
  const maximo = datos ? Math.max(1, ...datos.serie.map((x) => x.ficha)) : 1

  return (
    <div className="fondo">
      <div className="hoja" role="dialog" aria-modal="true" aria-label="Rendimiento de la unidad">
        <div className="fila">
          <div>
            <h1>Rendimiento</h1>
            <p className="sub">{unidad.titulo}</p>
          </div>
          <button className="btn sm" type="button" onClick={cerrar}>Cerrar</button>
        </div>

        <div className="chips" role="group" aria-label="Período">
          {DIAS.map((n) => <button key={n} type="button" className="chip" aria-pressed={dias === n} onClick={() => setDias(n)}>Últimos {n} días</button>)}
        </div>

        {error && <div className="notice" role="alert">No pudimos cargar el rendimiento: {error}</div>}
        {!error && datos === undefined && <p className="sub">Cargando…</p>}
        {datos === null && <p className="sub">No encontramos esta unidad.</p>}

        {datos && d && (
          <>
            <div className="rend-tiles">
              <Tile nombre="Visitas a la ficha" n={datos.actual.ficha} previo={datos.previo.ficha} />
              <Tile nombre="Apariciones en el catálogo" n={datos.actual.catalogo} previo={datos.previo.catalogo} />
              <Tile nombre="Clics en WhatsApp" n={datos.actual.whatsapp} previo={datos.previo.whatsapp} />
              <Tile nombre="Consultas y leads" n={datos.consultas} previo={datos.consultas_previo} />
            </div>

            {datos.actual.ficha > 0 && (
              <p className="sub">De cada 100 personas que abrieron la ficha, {Math.round((c / datos.actual.ficha) * 100)} {Math.round((c / datos.actual.ficha) * 100) === 1 ? 'contactó' : 'contactaron'} a la agencia.</p>
            )}

            <div className="titulo">Visitas a la ficha por día</div>
            <div className="rend-barras" role="img" aria-label={`Visitas a la ficha por día en los últimos ${datos.dias} días: ${datos.actual.ficha} en total`}>
              {datos.serie.map((x) => (
                <span key={x.dia} className="rend-barra" title={`${x.dia}: ${x.ficha}`}>
                  <i style={{ height: `${Math.max(x.ficha ? 6 : 2, (x.ficha / maximo) * 100)}%` }} />
                </span>
              ))}
            </div>

            <div className={`rend-diag ${d.nivel}`} role="status">
              <b>{d.titulo}</b>
              <span>{d.detalle}</span>
              {d.editar && <button type="button" className="btn sm" onClick={editar}>Editar unidad</button>}
            </div>

            <p className="sub">Son las visitas a tu tienda web. No cuentan al personal de la agencia con sesión abierta ni a los robots, y cada persona suma una vez por sesión.</p>
          </>
        )}
      </div>
    </div>
  )
}

function Tile({ nombre, n, previo }: { nombre: string; n: number; previo: number }) {
  const v = variacion(n, previo)
  return (
    <div className="rend-tile">
      <span className="sub">{nombre}</span>
      <b>{n}</b>
      <span className={`rend-var ${v?.sube === true ? 'sube' : v?.sube === false ? 'baja' : ''}`}>{v ? `${v.texto} vs. período anterior` : 'sin datos aún'}</span>
    </div>
  )
}
