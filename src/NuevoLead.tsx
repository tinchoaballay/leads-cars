import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import { normalizarTelefono } from './dominio/telefono'
import { ETAPAS } from './dominio/tipos'

const ORIGENES = ['WhatsApp', 'Instagram', 'Facebook', 'Mercado Libre', 'Google', 'Web propia', 'Salón de ventas', 'Referido', 'Teléfono', 'Otro']
const MARCAS = ['Chevrolet', 'Citroën', 'Fiat', 'Ford', 'Honda', 'Hyundai', 'Jeep', 'Nissan', 'Peugeot', 'Renault', 'Toyota', 'Volkswagen']

type Duplicado = { cliente: string; telefono: string; lead_id: string | null; auto: string | null; etapa: string | null; vendedor: string | null }
type Persona = { id: string; nombre: string }

function ultimoOrigen() {
  try { return localStorage.getItem('origen') ?? 'WhatsApp' } catch { return 'WhatsApp' }
}

export default function NuevoLead({ esGerente, cerrar, guardado }: {
  esGerente: boolean
  cerrar: () => void
  guardado: (mensaje: string) => void
}) {
  const db = supabase!
  const [telefono, setTelefono] = useState('')
  const [dup, setDup] = useState<Duplicado | null>(null)
  const [vendedores, setVendedores] = useState<Persona[]>([])
  const [yo, setYo] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    if (!esGerente) return
    void Promise.all([db.from('perfiles').select('id,nombre').eq('activo', true).order('creado_en'), db.auth.getSession()])
      .then(([p, s]) => {
        setVendedores((p.data ?? []) as Persona[])
        setYo(s.data.session?.user.id ?? '')
      })
  }, [db, esGerente])

  // Busca duplicados mientras se escribe el teléfono.
  useEffect(() => {
    const numero = normalizarTelefono(telefono)
    let vigente = true
    setDup(null)
    if (numero.replace(/\D/g, '').length < 7) return
    const espera = setTimeout(async () => {
      const { data } = await db.rpc('buscar_duplicado', { p_telefono: numero })
      if (vigente) setDup((data as Duplicado[] | null)?.[0] ?? null)
    }, 400)
    return () => { vigente = false; clearTimeout(espera) }
  }, [db, telefono])

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const agregar = dup?.lead_id && f.eleccion === 'agregar'
    setOcupado(true)
    setAviso('')
    const { error } = await db.rpc('crear_lead', {
      d: { ...f, telefono: normalizarTelefono(f.telefono), usado: f.usado === 'on', agregar_a: agregar ? dup.lead_id : null },
    })
    setOcupado(false)
    if (error) return setAviso(error.message)
    try { localStorage.setItem('origen', f.origen) } catch { /* sin almacenamiento */ }
    guardado(agregar ? 'Consulta agregada al lead existente.' : 'Listo. Quedó una tarea de primer contacto en 1 hora.')
  }

  return (
    <div className="fondo">
      <div className="hoja" role="dialog" aria-modal="true" aria-label="Nuevo lead">
        <div className="fila">
          <h1>Nuevo lead</h1>
          <button className="btn sm" onClick={cerrar}>Cerrar</button>
        </div>
        <form className="f" onSubmit={enviar}>
          <label>Nombre<input name="nombre" required autoFocus autoComplete="off" /></label>
          <label>
            Teléfono
            <input name="telefono" type="tel" inputMode="tel" required autoComplete="off" placeholder="381 555-0100"
              value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          </label>
          {dup && (
            <div className="notice">
              <b>Ya existe {dup.cliente} ({dup.telefono})</b>
              {dup.lead_id ? (
                <>
                  <span>
                    Tiene un lead abierto: {dup.auto ?? 'sin auto'} · {ETAPAS.find(([k]) => k === dup.etapa)?.[1]} · {dup.vendedor ?? 'sin asignar'}.
                  </span>
                  <label className="chk"><input type="radio" name="eleccion" value="agregar" defaultChecked /> Agregar la consulta a ese lead</label>
                  <label className="chk"><input type="radio" name="eleccion" value="nuevo" /> Crear un lead nuevo</label>
                </>
              ) : <span>Se usa su ficha, sin duplicarla.</span>}
            </div>
          )}
          <div className="auto">
            <input name="marca" list="marcas" placeholder="Marca" aria-label="Marca" />
            <input name="modelo" placeholder="Modelo" aria-label="Modelo" />
            <input name="anio" type="number" min={1980} max={2035} placeholder="Año" aria-label="Año" />
            <datalist id="marcas">{MARCAS.map((m) => <option key={m} value={m} />)}</datalist>
          </div>
          <label>
            ¿Por dónde llegó?
            <select name="origen" defaultValue={ultimoOrigen()}>{ORIGENES.map((o) => <option key={o}>{o}</option>)}</select>
          </label>
          {esGerente && yo && (
            <label>
              Vendedor asignado
              <select name="vendedor" defaultValue={yo}>{vendedores.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}</select>
            </label>
          )}
          <details>
            <summary>Agregar más datos (opcional)</summary>
            <div className="f">
              <label>Presupuesto<input name="presupuesto" placeholder="Ej. USD 15.000" /></label>
              <label>Forma de pago<select name="forma_pago"><option value="">—</option><option>Contado</option><option>Financiado</option><option>Mixto</option></select></label>
              <label>Email<input name="email" type="email" /></label>
              <label className="chk"><input type="checkbox" name="usado" /> Quiere entregar un usado</label>
              <label>Nota<input name="nota" /></label>
            </div>
          </details>
          {aviso && <div className="notice" role="alert">{aviso}</div>}
          <button className="btn p big" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar lead'}</button>
        </form>
      </div>
    </div>
  )
}
