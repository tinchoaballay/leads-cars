import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { CONTACTO_EMAIL } from './config'
import './index.css'

type Estado = {
  agencia: string
  nombre: string
  rol: 'vendedor' | 'gerente'
  estado: 'prueba' | 'activa' | 'suspendida'
  vence_en: string | null
  tiene_acceso: boolean
}

type Agencia = {
  id: string
  nombre: string
  email: string | null
  estado: Estado['estado']
  prueba_hasta: string
  activa_hasta: string | null
  tiene_acceso: boolean
}

const db = supabase!
const fecha = (v: string) => new Date(v).toLocaleDateString('es-AR')
const salir = () => db.auth.signOut()

function traducir(mensaje: string) {
  if (/invalid login/i.test(mensaje)) return 'Email o contraseña incorrectos.'
  if (/not confirmed/i.test(mensaje)) return 'Primero confirmá tu email con el enlace que te mandamos.'
  if (/already registered/i.test(mensaje)) return 'Ese email ya tiene una cuenta. Probá ingresar.'
  if (/rate limit/i.test(mensaje)) return 'Demasiados intentos. Esperá un rato y probá de nuevo.'
  if (/at least/i.test(mensaje)) return 'La contraseña es muy corta.'
  return mensaje
}

function Tarjeta({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="centro">
      <div className="box">
        <div className="brand">Leads</div>
        <h1>{titulo}</h1>
        {children}
      </div>
    </main>
  )
}

function Ingreso() {
  const [registro, setRegistro] = useState(false)
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setOcupado(true)
    setAviso('')
    const { data, error } = registro
      ? await db.auth.signUp({
          email: d.email,
          password: d.password,
          options: {
            data: { agencia: d.agencia, nombre: d.nombre },
            emailRedirectTo: window.location.origin,
          },
        })
      : await db.auth.signInWithPassword({ email: d.email, password: d.password })
    setOcupado(false)
    if (error) setAviso(traducir(error.message))
    else if (registro && !data.session) setAviso('Te mandamos un email. Abrí el enlace para activar tu cuenta.')
  }

  return (
    <Tarjeta titulo={registro ? 'Probalo gratis 14 días' : 'Ingresar'}>
      <form className="f" onSubmit={enviar}>
        {registro && (
          <>
            <label>Nombre de la agencia<input name="agencia" required /></label>
            <label>Tu nombre<input name="nombre" required /></label>
          </>
        )}
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>
          Contraseña
          <input name="password" type="password" minLength={6} required
            autoComplete={registro ? 'new-password' : 'current-password'} />
        </label>
        {aviso && <div className="notice" role="alert">{aviso}</div>}
        <button className="btn p big" disabled={ocupado}>
          {ocupado ? 'Un momento…' : registro ? 'Crear cuenta' : 'Ingresar'}
        </button>
      </form>
      <button className="link" onClick={() => { setRegistro(!registro); setAviso('') }}>
        {registro ? 'Ya tengo cuenta' : 'Crear cuenta gratis'}
      </button>
    </Tarjeta>
  )
}

// Para quien tiene usuario pero todavía no tiene agencia.
function CrearAgencia({ session, listo }: { session: Session; listo: () => void }) {
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const meta = session.user.user_metadata

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    setOcupado(true)
    const { error } = await db.rpc('registrar_agencia', {
      nombre_agencia: d.get('agencia'),
      nombre_persona: d.get('nombre'),
    })
    setOcupado(false)
    if (error) setAviso(error.message)
    else listo()
  }

  return (
    <Tarjeta titulo="Un paso más">
      <form className="f" onSubmit={enviar}>
        <label>Nombre de la agencia<input name="agencia" defaultValue={meta.agencia} required /></label>
        <label>Tu nombre<input name="nombre" defaultValue={meta.nombre} required /></label>
        {aviso && <div className="notice" role="alert">{aviso}</div>}
        <button className="btn p big" disabled={ocupado}>Empezar mi prueba gratis</button>
      </form>
      <button className="link" onClick={salir}>Salir</button>
    </Tarjeta>
  )
}

function Bloqueada({ estado }: { estado: Estado }) {
  const vencida = estado.vence_en !== null && new Date(estado.vence_en) < new Date()
  const titulo =
    estado.estado === 'suspendida' ? 'Tu cuenta está pausada'
    : !vencida ? 'Tu usuario está desactivado'
    : estado.estado === 'prueba' ? 'Tu prueba gratis terminó'
    : 'Tu membresía venció'
  const asunto = encodeURIComponent(`Quiero la membresía - ${estado.agencia}`)

  if (estado.estado !== 'suspendida' && !vencida) {
    return (
      <Tarjeta titulo={titulo}>
        <p>Pedile al gerente de tu agencia que lo active.</p>
        <button className="link" onClick={salir}>Salir</button>
      </Tarjeta>
    )
  }

  return (
    <Tarjeta titulo={titulo}>
      <p>Tus datos están guardados. Activá tu membresía y seguí donde dejaste.</p>
      <div className="notice">
        <b>Promo por tiempo limitado</b>
        Escribinos ahora y enterate de la oferta antes de que termine.
      </div>
      <a className="btn p big" href={`mailto:${CONTACTO_EMAIL}?subject=${asunto}`}>Quiero la promo</a>
      <p className="sub">O escribinos a <b>{CONTACTO_EMAIL}</b></p>
      <button className="link" onClick={salir}>Salir</button>
    </Tarjeta>
  )
}

function PanelAdmin({ volver }: { volver: () => void }) {
  const [agencias, setAgencias] = useState<Agencia[] | null>(null)
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    const { data, error } = await db.rpc('admin_listar_agencias')
    if (error) setAviso(error.message)
    else setAgencias(data as Agencia[])
  }, [])

  useEffect(() => { void cargar() }, [cargar])

  async function cambiar(a: Agencia, estado: 'activa' | 'suspendida', dias?: number) {
    const detalle = estado === 'suspendida' ? 'Suspender' : dias ? `Activar por ${dias} días` : 'Activar sin vencimiento'
    if (!window.confirm(`${detalle}: ${a.nombre}`)) return
    const { error } = await db.rpc('admin_cambiar_estado', {
      p_agencia: a.id,
      p_estado: estado,
      p_hasta: dias ? new Date(Date.now() + dias * 86400000).toISOString() : null,
    })
    setAviso(error ? error.message : '')
    void cargar()
  }

  return (
    <main className="pagina">
      <div className="fila">
        <h1>Agencias</h1>
        <button className="btn sm" onClick={volver}>Volver</button>
      </div>
      {aviso && <div className="notice" role="alert">{aviso}</div>}
      {!agencias && !aviso && <p className="sub">Cargando…</p>}
      {agencias?.map((a) => (
        <div className="box" key={a.id}>
          <div className="fila">
            <b>{a.nombre}</b>
            <span className={a.tiene_acceso ? 'pill ok' : 'pill no'}>{a.tiene_acceso ? 'Con acceso' : 'Bloqueada'}</span>
          </div>
          <div className="sub">
            {a.email ?? 'Sin gerente'} · {a.estado}
            {a.estado === 'prueba' && ` hasta ${fecha(a.prueba_hasta)}`}
            {a.estado === 'activa' && (a.activa_hasta ? ` hasta ${fecha(a.activa_hasta)}` : ' sin vencimiento')}
          </div>
          <div className="acciones">
            <button className="btn sm" onClick={() => cambiar(a, 'activa', 30)}>Activar 30 días</button>
            <button className="btn sm" onClick={() => cambiar(a, 'activa')}>Sin vencimiento</button>
            <button className="btn sm" onClick={() => cambiar(a, 'suspendida')}>Suspender</button>
          </div>
        </div>
      ))}
    </main>
  )
}

function Cuenta({ session }: { session: Session }) {
  const [datos, setDatos] = useState<{ estado: Estado | null; admin: boolean } | null>(null)
  const [error, setError] = useState('')
  const [panel, setPanel] = useState(false)

  const cargar = useCallback(async () => {
    const [e, a] = await Promise.all([db.rpc('mi_estado'), db.rpc('soy_superadmin')])
    const falla = e.error ?? a.error
    if (falla) setError(falla.message)
    else setDatos({ estado: (e.data as Estado[])[0] ?? null, admin: a.data === true })
  }, [])

  useEffect(() => { void cargar() }, [cargar])

  if (error) {
    return (
      <Tarjeta titulo="No pudimos cargar tu cuenta">
        <p className="sub">{error}</p>
        <button className="btn" onClick={() => window.location.reload()}>Reintentar</button>
        <button className="link" onClick={salir}>Salir</button>
      </Tarjeta>
    )
  }
  if (!datos) return <p className="centro sub">Cargando…</p>
  if (panel && datos.admin) return <PanelAdmin volver={() => { setPanel(false); void cargar() }} />

  const { estado, admin } = datos
  const botonAdmin = admin && <button className="btn" onClick={() => setPanel(true)}>Panel de superadmin</button>

  if (!estado) {
    return admin
      ? <Tarjeta titulo="Superadmin">{botonAdmin}<button className="link" onClick={salir}>Salir</button></Tarjeta>
      : <CrearAgencia session={session} listo={cargar} />
  }
  if (!estado.tiene_acceso) return <><Bloqueada estado={estado} /><div className="centro-pie">{botonAdmin}</div></>

  return (
    <Tarjeta titulo={`Hola, ${estado.nombre}`}>
      <p>{estado.agencia} · {estado.rol}</p>
      {estado.estado === 'prueba' && estado.vence_en && (
        <div className="notice">Tu prueba gratis dura hasta el {fecha(estado.vence_en)}.</div>
      )}
      <p className="sub">Pronto vas a ver acá tus leads para hoy.</p>
      {botonAdmin}
      <button className="link" onClick={salir}>Salir</button>
    </Tarjeta>
  )
}

function Sesion() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_evento, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return <p className="centro sub">Cargando…</p>
  if (!session) return <Ingreso />
  return <Cuenta key={session.user.id} session={session} />
}

export default function App() {
  if (!supabase) {
    return <Tarjeta titulo="Falta configurar"><p>No están cargadas VITE_SUPABASE_URL y VITE_SUPABASE_KEY.</p></Tarjeta>
  }
  return <Sesion />
}
