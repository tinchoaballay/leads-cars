import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import RegistroCampos from './RegistroCampos'
import CamposAuto from './CamposAuto'
import { FormularioInteres } from './Intereses'
import { estaVacio, filaDeInteres, INTERES_VACIO, validarInteres, type FormInteres } from './dominio/intereses'
import { AUTO_LEAD_VACIO, leerNumero, type AutoLead } from './dominio/unidades'
import { armarRegistro, registroInicial } from './dominio/armarRegistro'
import { normalizarTelefono } from './dominio/telefono'
import { ETAPAS, type ConfigScore, type Lead } from './dominio/tipos'

const ORIGENES = ['WhatsApp', 'Instagram', 'Facebook', 'Mercado Libre', 'Google', 'Web propia', 'Salón de ventas', 'Referido', 'Teléfono', 'Otro']

type Duplicado = { cliente: string; telefono: string; lead_id: string | null; auto: string | null; etapa: string | null; vendedor: string | null }
type Persona = { id: string; nombre: string }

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
  const [autos, setAutos] = useState<AutoLead[]>([{ ...AUTO_LEAD_VACIO }])
  const [interes, setInteres] = useState<FormInteres>(INTERES_VACIO)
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

  const cambiarAuto = (i: number, valor: AutoLead) => setAutos((a) => a.map((x, j) => (j === i ? valor : x)))

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const agregar = !!dup?.lead_id && eleccion === 'agregar'
    const dni = (f.dni ?? '').replace(/\D/g, '')
    if (dni && (dni.length < 6 || dni.length > 9)) return setAviso('El DNI debe tener entre 6 y 9 números.')

    const monto = leerNumero(f.presupuesto_monto ?? '')
    if ((f.presupuesto_monto ?? '').trim() && (monto === null || monto < 0)) return setAviso('El presupuesto no es válido.')

    if (!estaVacio(interes)) {
      const problema = validarInteres(interes)
      if (problema) return setAviso(problema)
    }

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
    const { data: leadId, error } = await db.rpc('nuevo_lead', {
      d: {
        ...f,
        presupuesto_monto: monto === null ? '' : String(monto),
        dni,
        telefono: normalizarTelefono(f.telefono),
        marca: principal.marca, modelo: principal.modelo, anio: principal.anio, unidad_id: principal.unidad_id,
        autos: otros.filter((a) => a.marca || a.modelo || a.anio || a.unidad_id).map(({ marca, modelo, anio, unidad_id }) => ({ marca, modelo, anio, unidad_id })),
        usado: form.usado,
        agregar_a: agregar ? dup.lead_id : null,
        registro,
      },
    })
    if (error) {
      setOcupado(false)
      return setAviso(error.message)
    }
    // Lo que busca se guarda aparte; si fallara, el lead ya está y se puede completar desde la ficha.
    let sinInteres = false
    if (!estaVacio(interes) && leadId) {
      const { error: e2 } = await db.from('lead_intereses').insert({ lead_id: leadId as string, ...filaDeInteres(interes) })
      sinInteres = !!e2
    }
    setOcupado(false)
    try { localStorage.setItem('origen', f.origen) } catch { /* sin almacenamiento */ }
    if (sinInteres) return guardado('El lead se guardó, pero no pudimos guardar lo que busca. Agregalo desde su ficha.')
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
                    Tiene un lead abierto: {dup.auto ?? 'sin vehículo'} · {ETAPAS.find(([k]) => k === dup.etapa)?.[1]} · {dup.vendedor ?? 'sin asignar'}.
                  </span>
                  <label className="chk"><input type="radio" name="eleccion" checked={eleccion === 'agregar'} onChange={() => setEleccion('agregar')} /> Agregar la consulta a ese lead</label>
                  <label className="chk"><input type="radio" name="eleccion" checked={eleccion === 'nuevo'} onChange={() => setEleccion('nuevo')} /> Crear un lead nuevo</label>
                </>
              ) : <span>Se usa su ficha, sin duplicarla.</span>}
            </div>
          )}
          <label>DNI (opcional)<input name="dni" inputMode="numeric" autoComplete="off" placeholder="Solo números" /></label>

          <div className="titulo">Vehículo de interés</div>
          {autos.map((a, i) => (
            <div className="auto-fila" key={i}>
              <div style={{ flex: 1 }}><CamposAuto valor={a} cambiar={(v) => cambiarAuto(i, v)} etiqueta={` ${i + 1}`} /></div>
              {i > 0 && <button type="button" className="btn sm" aria-label="Quitar este vehículo" onClick={() => setAutos((x) => x.filter((_, j) => j !== i))}>✕</button>}
            </div>
          ))}
          <button type="button" className="link" onClick={() => setAutos((a) => [...a, { ...AUTO_LEAD_VACIO }])}>+ Agregar otro auto</button>
          <details>
            <summary>¿Busca un tipo de vehículo? (opcional)</summary>
            <p className="sub">Si todavía no sabe cuál quiere, anotá qué busca y te avisamos cuando entre una unidad que le encaje.</p>
            <FormularioInteres valor={interes} cambiar={setInteres} />
          </details>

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
              <div className="grilla">
                <label>Presupuesto<input name="presupuesto_monto" inputMode="numeric" autoComplete="off" placeholder="Ej. 15000" /></label>
                <label>Moneda<select name="presupuesto_moneda"><option value="USD">Dólares (USD)</option><option value="ARS">Pesos ($)</option></select></label>
              </div>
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
