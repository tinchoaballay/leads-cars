import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import RegistroCampos from './RegistroCampos'
import { armarRegistro, registroInicial } from './dominio/armarRegistro'
import { normalizarTelefono } from './dominio/telefono'
import { ETAPAS, type ConfigScore, type Lead } from './dominio/tipos'

const ORIGENES = ['WhatsApp', 'Instagram', 'Facebook', 'Mercado Libre', 'Google', 'Web propia', 'Salón de ventas', 'Referido', 'Teléfono', 'Otro']
const MARCAS = ['Chevrolet', 'Citroën', 'Fiat', 'Ford', 'Honda', 'Hyundai', 'Jeep', 'Nissan', 'Peugeot', 'Renault', 'Toyota', 'Volkswagen']

type Duplicado = { cliente: string; telefono: string; lead_id: string | null; auto: string | null; etapa: string | null; vendedor: string | null }
type Persona = { id: string; nombre: string }
type Auto = { marca: string; modelo: string; anio: string }
const AUTO_VACIO: Auto = { marca: '', modelo: '', anio: '' }

// Un lead recién cargado: todavía sin señales ni tareas.
const LEAD_NUEVO: Lead = { etapa: 'nuevo', credito: null, temperatura_manual: null, ultima_interaccion: new Date(), senales: [], tareas: [] }

function ultimoOrigen() {
  try { return localStorage.getItem('origen') ?? 'WhatsApp' } catch { return 'WhatsApp' }
}

export default function NuevoLead({ esGerente, config, cerrar, guardado }: {
  esGerente: boolean
  config: ConfigScore
  cerrar: () => void
  guardado: (mensaje: string) => void
}) {
  const db = supabase!
  const [telefono, setTelefono] = useState('')
  const [dup, setDup] = useState<Duplicado | null>(null)
  const [eleccion, setEleccion] = useState<'agregar' | 'nuevo'>('agregar')
  const [autos, setAutos] = useState<Auto[]>([{ ...AUTO_VACIO }])
  const [form, setForm] = useState(() => registroInicial(LEAD_NUEVO))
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

  const cambiarAuto = (i: number, campo: keyof Auto, valor: string) =>
    setAutos((a) => a.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)))

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const agregar = !!dup?.lead_id && eleccion === 'agregar'
    const dni = (f.dni ?? '').replace(/\D/g, '')
    if (dni && (dni.length < 6 || dni.length > 9)) return setAviso('El DNI debe tener entre 6 y 9 números.')

    let registro: Record<string, unknown> | null = null
    if (form.estado) {
      const r = armarRegistro({ ...LEAD_NUEVO, senales: form.usado ? ['usado'] : [] }, form, config, f.nombre)
      if ('error' in r) return setAviso(r.error)
      if (r.confirmar && !window.confirm(r.confirmar)) return
      registro = r.payload
    }

    const [principal, ...otros] = autos
    setOcupado(true)
    setAviso('')
    const { error } = await db.rpc('nuevo_lead', {
      d: {
        ...f,
        dni,
        telefono: normalizarTelefono(f.telefono),
        marca: principal.marca, modelo: principal.modelo, anio: principal.anio,
        autos: otros.filter((a) => a.marca || a.modelo || a.anio),
        usado: form.usado,
        agregar_a: agregar ? dup.lead_id : null,
        registro,
      },
    })
    setOcupado(false)
    if (error) return setAviso(error.message)
    try { localStorage.setItem('origen', f.origen) } catch { /* sin almacenamiento */ }
    guardado(agregar ? 'Consulta agregada al lead existente.'
      : registro ? 'Lead guardado y registrado.'
      : 'Listo. Quedó una tarea de primer contacto en 1 hora.')
  }

  return (
    <div className="fondo">
      <div className="hoja" role="dialog" aria-modal="true" aria-label="Nuevo lead">
        <div className="fila">
          <h1>Nuevo lead</h1>
          <button className="btn sm" type="button" onClick={cerrar}>Cerrar</button>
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
                  <label className="chk"><input type="radio" name="eleccion" checked={eleccion === 'agregar'} onChange={() => setEleccion('agregar')} /> Agregar la consulta a ese lead</label>
                  <label className="chk"><input type="radio" name="eleccion" checked={eleccion === 'nuevo'} onChange={() => setEleccion('nuevo')} /> Crear un lead nuevo</label>
                </>
              ) : <span>Se usa su ficha, sin duplicarla.</span>}
            </div>
          )}
          <label>DNI (opcional)<input name="dni" inputMode="numeric" autoComplete="off" placeholder="Solo números" /></label>

          <div className="titulo">Auto de interés</div>
          {autos.map((a, i) => (
            <div className="auto-fila" key={i}>
              <div className="auto">
                <input list="marcas" placeholder="Marca" aria-label={`Marca ${i + 1}`} value={a.marca} onChange={(e) => cambiarAuto(i, 'marca', e.target.value)} />
                <input placeholder="Modelo" aria-label={`Modelo ${i + 1}`} value={a.modelo} onChange={(e) => cambiarAuto(i, 'modelo', e.target.value)} />
                <input type="number" min={1980} max={2035} placeholder="Año" aria-label={`Año ${i + 1}`} value={a.anio} onChange={(e) => cambiarAuto(i, 'anio', e.target.value)} />
              </div>
              {i > 0 && <button type="button" className="btn sm" aria-label="Quitar este auto" onClick={() => setAutos((x) => x.filter((_, j) => j !== i))}>✕</button>}
            </div>
          ))}
          <datalist id="marcas">{MARCAS.map((m) => <option key={m} value={m} />)}</datalist>
          <button type="button" className="link" onClick={() => setAutos((a) => [...a, { ...AUTO_VACIO }])}>+ Agregar otro auto</button>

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
            </div>
          </details>

          <div className="titulo">¿Ya hablaste con él? (opcional)</div>
          <p className="sub">Si lo dejás sin elegir, queda una tarea de primer contacto en 1 hora.</p>
          <RegistroCampos lead={LEAD_NUEVO} config={config} form={form} setForm={setForm} />

          {aviso && <div className="notice" role="alert">{aviso}</div>}
          <div className="pie-fijo">
            <button className="btn p big" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar lead'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}
