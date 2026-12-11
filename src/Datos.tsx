import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { todo } from './todo'
import { armarCSV } from './dominio/csv'
import { ETAPAS } from './dominio/tipos'

type Conteo = { leads: number; clientes: number; ejemplo: number }
type Fila = {
  origen: string; etapa: string; marca: string | null; modelo: string | null; anio: number | null
  presupuesto: string | null; forma_pago: string | null
  clientes: { nombre: string; telefono: string; email: string | null; dni: string | null }
  lead_autos: { marca: string | null; modelo: string | null; anio: number | null }[]
}

export default function Datos({ cambio }: { cambio: (mensaje: string) => void }) {
  const db = supabase!
  const [conteo, setConteo] = useState<Conteo | null>(null)
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const [palabra, setPalabra] = useState('')

  const cargar = useCallback(async () => {
    const { data, error } = await db.rpc('contar_datos')
    if (error) setAviso(error.message)
    else setConteo(data as Conteo)
  }, [db])

  useEffect(() => { void cargar() }, [cargar])

  async function accion(nombre: 'cargar_datos_ejemplo' | 'borrar_datos_ejemplo', mensaje: (n: number) => string) {
    setOcupado(true)
    setAviso('')
    const { data, error } = await db.rpc(nombre)
    setOcupado(false)
    if (error) return setAviso(error.message)
    cambio(mensaje(data as number))
  }

  async function respaldo() {
    setOcupado(true)
    setAviso('')
    try {
      const filas = await todo<Fila>((a, b) => db.from('leads')
        .select('origen,etapa,marca,modelo,anio,presupuesto,forma_pago,clientes(nombre,telefono,email,dni),lead_autos(marca,modelo,anio)')
        .order('creado_en').order('id').range(a, b) as unknown as PromiseLike<{ data: Fila[] | null; error: { message: string } | null }>)
      const nombreEtapa = new Map<string, string>(ETAPAS)
      const texto = armarCSV(filas.map((f) => ({
        Nombre: f.clientes.nombre, 'Teléfono': f.clientes.telefono, DNI: f.clientes.dni, Marca: f.marca, Modelo: f.modelo, 'Año': f.anio,
        Origen: f.origen, Presupuesto: f.presupuesto, 'Forma de pago': f.forma_pago, Email: f.clientes.email,
        Notas: [`Etapa: ${nombreEtapa.get(f.etapa) ?? f.etapa}`,
          f.lead_autos.length ? `Otros autos: ${f.lead_autos.map((a) => [a.marca, a.modelo, a.anio].filter(Boolean).join(' ')).join(', ')}` : '',
        ].filter(Boolean).join('. '),
      })))
      // El BOM hace que Excel muestre bien las tildes.
      const url = URL.createObjectURL(new Blob(['﻿', texto], { type: 'text/csv;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `respaldo-leads-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setAviso((e as Error).message)
    }
    setOcupado(false)
  }

  async function borrarTodo() {
    setOcupado(true)
    setAviso('')
    const { data, error } = await db.rpc('borrar_todo', { p_confirmacion: palabra })
    setOcupado(false)
    if (error) return setAviso(error.message)
    const r = data as { leads: number; clientes: number }
    setBorrando(false)
    cambio(`Listo, empezás de cero. Se borraron ${r.leads} leads y ${r.clientes} clientes.`)
  }

  if (!conteo) return aviso ? <div className="notice" role="alert">{aviso}</div> : <p className="sub">Cargando…</p>

  return (
    <>
      <div>
        <h1>Datos</h1>
        <p className="sub">Hoy tenés {conteo.leads} leads y {conteo.clientes} clientes{conteo.ejemplo ? `, ${conteo.ejemplo} de ejemplo` : ''}.</p>
      </div>
      {aviso && <div className="notice" role="alert">{aviso}</div>}

      <section className="box">
        <div className="titulo">Datos de ejemplo</div>
        <p className="sub">Para probar el sistema sin cargar nada real. Se pueden sacar cuando quieras sin tocar tus datos.</p>
        <div className="acciones">
          <button className="btn" disabled={ocupado || conteo.ejemplo > 0} onClick={() => accion('cargar_datos_ejemplo', (n) => `Se cargaron ${n} leads de ejemplo.`)}>
            Cargar datos de ejemplo
          </button>
          <button className="btn" disabled={ocupado || conteo.ejemplo === 0} onClick={() => accion('borrar_datos_ejemplo', (n) => `Se borraron ${n} leads de ejemplo.`)}>
            Borrar datos de ejemplo
          </button>
        </div>
      </section>

      <section className="box peligro">
        <div className="titulo">Empezar de cero</div>
        <p className="sub">Borra todos los leads, clientes, tareas e historial. Se mantienen tu equipo, los puntos del score y tu plan. No se puede deshacer.</p>
        <div className="acciones">
          <button className="btn" disabled={ocupado || conteo.leads + conteo.clientes === 0} onClick={() => { setPalabra(''); setBorrando(true) }}>
            Empezar de cero…
          </button>
        </div>
      </section>

      {borrando && (
        <div className="fondo">
          <div className="hoja" role="dialog" aria-modal="true" aria-label="Empezar de cero">
            <h1>¿Empezar de cero?</h1>
            <p>Vas a borrar <b>{conteo.leads} leads</b> y <b>{conteo.clientes} clientes</b>, con sus tareas e historial.</p>
            <p className="sub">Antes podés bajar un respaldo en CSV. Después lo volvés a cargar con Importar CSV (marcando "base anterior").</p>
            <button className="btn" disabled={ocupado} onClick={respaldo}>Descargar respaldo (CSV)</button>
            <label>
              Para confirmar, escribí BORRAR
              <input value={palabra} onChange={(e) => setPalabra(e.target.value)} autoComplete="off" />
            </label>
            {aviso && <div className="notice" role="alert">{aviso}</div>}
            <div className="acciones">
              <button className="btn" disabled={ocupado} onClick={() => setBorrando(false)}>Cancelar</button>
              <button className="btn p" disabled={ocupado || palabra !== 'BORRAR'} onClick={borrarTodo}>
                {ocupado ? 'Borrando…' : 'Borrar todo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
