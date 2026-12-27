import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { CONTACTO_EMAIL } from './config'
import ParaHoy from './ParaHoy'
import Cabecera from './Cabecera'
import AvisoPrueba from './AvisoPrueba'
import Logo from './landing/Logo'
import { Rombos } from './landing/Formas'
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
  max_vendedores: number
  vendedores_activos: string[]
}

const db = supabase!
const fecha = (v: string) => new Date(v).toLocaleDateString('es-AR')
const salir = () => db.auth.signOut()
// El enlace que comparte el gerente termina en ?invitacion
const parametros = new URLSearchParams(window.location.search)
const invitado = parametros.has('invitacion')
// La landing lleva a /?registro (crear cuenta) o /?ingresar (entrar)
const quiereRegistro = parametros.has('registro')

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
    <main className="acceso">
      <div className="acceso-bg" aria-hidden="true"><Rombos /></div>
      <span className="acceso-logo"><Logo alto={30} /></span>
      <div className="box acceso-card">
        <h1>{titulo}</h1>
        {children}
      </div>
      <p className="acceso-pie">Inteligencia comercial para el negocio automotor</p>
    </main>
  )
}

function Ingreso() {
  const [registro, setRegistro] = useState(invitado || quiereRegistro)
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
    <Tarjeta titulo={registro ? (invitado ? 'Sumate a tu equipo' : 'Probalo gratis 14 días') : 'Ingresar'}>
      <form className="f" onSubmit={enviar}>
        {registro && (
          <>
            {!invitado && <label>Nombre de la agencia<input name="agencia" required /></label>}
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
      {!invitado && <a className="link" href="/">Volver al inicio</a>}
    </Tarjeta>
  )
}

function Sumarse({ session, agencia, listo }: { session: Session; agencia: string; listo: () => void }) {
  const [aviso, setAviso] = useState('')

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const { error } = await db.rpc('aceptar_invitacion', { p_nombre: d.get('nombre') })
    if (error) setAviso(error.message)
    else listo()
  }

  return (
    <Tarjeta titulo={`Te invitaron a ${agencia}`}>
      <form className="f" onSubmit={enviar}>
        <label>Tu nombre<input name="nombre" defaultValue={session.user.user_metadata.nombre} required /></label>
        {aviso && <div className="notice" role="alert">{aviso}</div>}
        <button className="btn p big">Sumarme como vendedor</button>
      </form>
      <button className="link" onClick={salir}>Salir</button>
    </Tarjeta>
  )
}

type Persona = { id: string; nombre: string; rol: string; activo: boolean }

function Equipo({ volver }: { volver: () => void }) {
  const [equipo, setEquipo] = useState<Persona[]>([])
  const [pendientes, setPendientes] = useState<string[]>([])
  const [maximo, setMaximo] = useState<number | null>(null)
  const [aviso, setAviso] = useState('')
  const enlace = `${window.location.origin}/?invitacion`

  const cargar = useCallback(async () => {
    const [p, i, a] = await Promise.all([
      db.from('perfiles').select('id,nombre,rol,activo').order('creado_en'),
      db.rpc('invitaciones_pendientes'),
      db.from('agencias').select('max_vendedores').single(),
    ])
    const falla = p.error ?? i.error ?? a.error
    if (falla) setAviso(falla.message)
    else {
      setEquipo(p.data as Persona[])
      setPendientes(i.data as string[])
      setMaximo((a.data as { max_vendedores: number }).max_vendedores)
    }
  }, [])

  useEffect(() => { void cargar() }, [cargar])

  async function invitar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const { error } = await db.rpc('invitar_vendedor', { p_email: new FormData(form).get('email') })
    setAviso(error ? error.message : 'Invitación creada. Mandale el enlace de abajo.')
    if (!error) form.reset()
    void cargar()
  }

  async function anular(email: string) {
    const { error } = await db.rpc('anular_invitacion', { p_email: email })
    setAviso(error ? error.message : '')
    void cargar()
  }

  async function alternar(p: Persona) {
    if (!window.confirm(`${p.activo ? 'Desactivar' : 'Activar'}: ${p.nombre}`)) return
    const { error } = await db.from('perfiles').update({ activo: !p.activo }).eq('id', p.id)
    setAviso(error ? error.message : '')
    void cargar()
  }

  return (
    <main className="pagina">
      <div className="fila">
        <h1>Mi equipo</h1>
        <button className="btn sm" onClick={volver}>Volver</button>
      </div>
      {maximo !== null && (
        <p className="sub">Vendedores activos: {equipo.filter((p) => p.rol === 'vendedor' && p.activo).length} de {maximo}</p>
      )}
      <form className="box f" onSubmit={invitar}>
        <label>Email del vendedor<input name="email" type="email" required /></label>
        <button className="btn p">Invitar</button>
      </form>
      {aviso && <div className="notice" role="status">{aviso}</div>}
      {pendientes.length > 0 && (
        <div className="box">
          <b>Invitaciones pendientes</b>
          {pendientes.map((email) => (
            <div className="fila" key={email}>
              <span className="sub">{email}</span>
              <button className="btn sm" onClick={() => anular(email)}>Anular</button>
            </div>
          ))}
          <span className="sub">Enlace para registrarse: <b>{enlace}</b></span>
          <button className="btn sm" onClick={() => navigator.clipboard.writeText(enlace).then(() => setAviso('Enlace copiado.'))}>
            Copiar enlace
          </button>
        </div>
      )}
      {equipo.map((p) => (
        <div className="box" key={p.id}>
          <div className="fila">
            <span><b>{p.nombre}</b> <span className="sub">{p.rol}{!p.activo && ' · desactivado'}</span></span>
            {p.rol === 'vendedor' && (
              <button className="btn sm" onClick={() => alternar(p)}>{p.activo ? 'Desactivar' : 'Activar'}</button>
            )}
          </div>
        </div>
      ))}
    </main>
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

  async function cambiarLimite(a: Agencia) {
    const v = window.prompt(`Máximo de vendedores para ${a.nombre}`, String(a.max_vendedores))
    if (v === null) return
    if (!/^\d+$/.test(v.trim())) return setAviso('Escribí un número entero.')
    const { error } = await db.rpc('admin_cambiar_limite', { p_agencia: a.id, p_max: Number(v) })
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
          <div className="sub">
            Vendedores activos: <b>{a.vendedores_activos.length} de {a.max_vendedores}</b>
            {a.vendedores_activos.length > 0 && ` · ${a.vendedores_activos.join(', ')}`}
          </div>
          <div className="acciones">
            <button className="btn sm" onClick={() => cambiar(a, 'activa', 30)}>Activar 30 días</button>
            <button className="btn sm" onClick={() => cambiar(a, 'activa')}>Sin vencimiento</button>
            <button className="btn sm" onClick={() => cambiar(a, 'suspendida')}>Suspender</button>
            <button className="btn sm" onClick={() => cambiarLimite(a)}>Cambiar límite</button>
          </div>
        </div>
      ))}
    </main>
  )
}

function Cuenta({ session }: { session: Session }) {
  const [datos, setDatos] = useState<{ estado: Estado | null; admin: boolean; invitacion?: string } | null>(null)
  const [verEquipo, setVerEquipo] = useState(false)
  const [error, setError] = useState('')
  const [panel, setPanel] = useState(false)

  const cargar = useCallback(async () => {
    const [e, a] = await Promise.all([db.rpc('mi_estado'), db.rpc('soy_superadmin')])
    const falla = e.error ?? a.error
    if (falla) return setError(falla.message)
    const estado = (e.data as Estado[])[0] ?? null
    let invitacion: string | undefined
    if (!estado) {
      const i = await db.rpc('mi_invitacion')
      if (i.error) return setError(i.error.message)
      invitacion = (i.data as { agencia: string }[])[0]?.agencia
    }
    setDatos({ estado, admin: a.data === true, invitacion })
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

  const { estado, admin, invitacion } = datos
  const cab = estado && estado.tiene_acceso && (
    <>
    <Cabecera
      nombre={estado.nombre}
      agencia={estado.agencia}
      rol={estado.rol}
      esAdmin={admin}
      verEquipo={() => setVerEquipo(true)}
      verAdmin={() => setPanel(true)}
      salir={salir}
    />
    {estado.estado === 'prueba' && estado.vence_en && (
      <AvisoPrueba venceEn={estado.vence_en} agencia={estado.agencia} esGerente={estado.rol === 'gerente'} />
    )}
    </>
  )
  if (verEquipo) return <>{cab}<Equipo volver={() => setVerEquipo(false)} /></>
  const botonAdmin = admin && <button className="btn" onClick={() => setPanel(true)}>Panel de superadmin</button>

  if (!estado) {
    if (invitacion) return <Sumarse session={session} agencia={invitacion} listo={cargar} />
    if (invitado && !admin) {
      return (
        <Tarjeta titulo="No encontramos tu invitación">
          <p>Pedile al gerente que te invite con el email <b>{session.user.email}</b> y recargá la página.</p>
          <button className="link" onClick={salir}>Salir</button>
        </Tarjeta>
      )
    }
    return admin
      ? <Tarjeta titulo="Superadmin">{botonAdmin}<button className="link" onClick={salir}>Salir</button></Tarjeta>
      : <CrearAgencia session={session} listo={cargar} />
  }
  if (!estado.tiene_acceso) return <><Bloqueada estado={estado} /><div className="centro-pie">{botonAdmin}</div></>

  return (
    <>
      {cab}
      <main className="pagina">
        <ParaHoy esGerente={estado.rol === 'gerente'} agencia={estado.agencia} />
      </main>
    </>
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
