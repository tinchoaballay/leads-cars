import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import Registrar from './Registrar'
import CamposAuto from './CamposAuto'
import { QueBusca } from './Intereses'
import { enlaceCompartir, mensajeCompartir, rutaTienda } from './dominio/tienda'
import { AUTO_LEAD_VACIO, leerNumero, tituloUnidad, type AutoLead, type EstadoUnidad } from './dominio/unidades'
import { proximaTarea } from './dominio/paraHoy'
import { calcularScore, estaAbierto, temperatura } from './dominio/score'
import { numeroWhatsApp } from './dominio/telefono'
import { ETAPAS, type ConfigScore, type Credito, type Etapa, type Senal, type Tarea, type Temperatura } from './dominio/tipos'
import { CREDITOS, fechaHora, MOTIVOS, SENALES, TEMPERATURA } from './textos'

const ESTADOS_UNIDAD_TXT: Record<EstadoUnidad, string> = { disponible: 'Disponible', reservada: 'Reservada', vendida: 'Vendida' }

function autoInicial(f: { marca: string | null; modelo: string | null; anio: number | null; unidad_id: string | null }, u: UnidadInfo | null): AutoLead {
  return { marca: f.marca ?? '', modelo: f.modelo ?? '', anio: f.anio ? String(f.anio) : '', unidad_id: f.unidad_id, unidad_texto: u ? tituloUnidad(u) : '' }
}

function EditorAuto({ inicial, boton, etiqueta, guardar }: { inicial: AutoLead; boton: string; etiqueta?: string; guardar: (a: AutoLead) => void }) {
  const [auto, setAuto] = useState(inicial)
  return (
    <form className="f" onSubmit={(e) => { e.preventDefault(); guardar(auto) }}>
      <CamposAuto valor={auto} cambiar={setAuto} etiqueta={etiqueta} />
      <button className="btn sm">{boton}</button>
    </form>
  )
}

const TIPOS_TAREA = ['Llamar', 'Responder', 'Enviar cotización', 'Coordinar visita', 'Visita / test drive', 'Pedir documentación', 'Volver a contactar']

type UnidadInfo = {
  id: string; marca: string; modelo: string; version: string; anio: number; estado: EstadoUnidad
  tipo: string; km: number | null; precio: number | null; moneda: string; publicada: boolean
}

async function traer(id: string) {
  const db = supabase!
  const [lead, config, perfiles, consultas, agencia] = await Promise.all([
    db.from('leads')
      .select('*,clientes(id,nombre,telefono,email,dni),lead_autos(id,marca,modelo,anio,unidad_id,creada_en),tareas(id,tipo,vence_en,estado),eventos_score(senal,creado_en),actividades(id,tipo,resultado,nota,es_sistema,por,creada_en)')
      .eq('id', id).single(),
    db.from('config_score').select('*').single(),
    db.from('perfiles').select('id,nombre'),
    db.rpc('consultas_por_unidad'),
    db.from('agencias').select('slug,mostrar_precios').limit(1).single(),
  ])
  const error = lead.error ?? config.error ?? perfiles.error ?? consultas.error
  if (error) throw new Error(error.message)
  const f = lead.data
  const ids = [f.unidad_id, ...(f.lead_autos as { unidad_id: string | null }[]).map((a) => a.unidad_id)].filter(Boolean) as string[]
  const filas = ids.length
    ? ((await db.from('unidades').select('id,marca,modelo,version,anio,estado,tipo,km,precio,moneda,publicada').in('id', ids)).data ?? []) as UnidadInfo[]
    : []
  const unidades = new Map(filas.map((u) => [u.id, u]))
  const abiertasPorUnidad = new Map((consultas.data as { unidad_id: string; abiertas: number }[]).map((c) => [c.unidad_id, Number(c.abiertas)]))
  const nombres = new Map(perfiles.data!.map((p) => [p.id as string, p.nombre as string]))
  return {
    f,
    tienda: agencia.data as { slug: string; mostrar_precios: boolean } | null,
    unidad: f.unidad_id ? (unidades.get(f.unidad_id as string) ?? null) : null,
    otrosAbiertos: f.unidad_id ? Math.max(0, (abiertasPorUnidad.get(f.unidad_id as string) ?? 0) - (['ganado', 'perdido'].includes(f.etapa) ? 0 : 1)) : 0,
    config: config.data as ConfigScore,
    quien: (u: string | null) => (u ? (nombres.get(u) ?? '—') : 'Sin asignar'),
    lead: {
      id: f.id as string,
      etapa: f.etapa as Etapa,
      credito: f.credito as Credito | null,
      temperatura_manual: f.temperatura_manual as Temperatura | null,
      ultima_interaccion: new Date(f.ultima_interaccion),
      senales: (f.eventos_score as { senal: Senal }[]).map((e) => e.senal),
      tareas: (f.tareas as (Omit<Tarea, 'vence_en'> & { vence_en: string })[]).map((t) => ({ ...t, vence_en: new Date(t.vence_en) })),
      cliente: f.clientes.nombre as string,
      auto: [f.marca, f.modelo, f.anio].filter(Boolean).join(' ') || 'Sin vehículo cargado',
      otrosAutos: (f.lead_autos as { id: string; marca: string | null; modelo: string | null; anio: number | null; unidad_id: string | null; creada_en: string }[])
        .sort((a, b) => a.creada_en.localeCompare(b.creada_en))
        .map((a) => ({ id: a.id, texto: [a.marca, a.modelo, a.anio].filter(Boolean).join(' ') || 'Sin datos', delStock: !!a.unidad_id })),
    },
  }
}

function manana10() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(10, 0, 0, 0)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export default function Ficha({ id, cerrar }: { id: string; cerrar: () => void }) {
  const [datos, setDatos] = useState<Awaited<ReturnType<typeof traer>> | null>(null)
  const [aviso, setAviso] = useState('')
  const [perdiendo, setPerdiendo] = useState(false)
  const [registrando, setRegistrando] = useState(false)

  const cargar = useCallback(() => {
    traer(id).then(setDatos).catch((e: Error) => setAviso(e.message))
  }, [id])
  useEffect(() => { cargar() }, [cargar])

  if (!datos) {
    return (
      <div className="fondo"><div className="hoja">
        <p className="sub">{aviso || 'Cargando…'}</p>
        <button className="btn" onClick={cerrar}>Cerrar</button>
      </div></div>
    )
  }

  const { f, lead, config, quien, unidad, otrosAbiertos, tienda } = datos
  const abierto = estaAbierto(lead.etapa)
  const score = calcularScore(lead, config)
  const temp = temperatura(lead, config)
  const proxima = proximaTarea(lead)
  const telefono = f.clientes.telefono as string

  async function listo(error: { message: string } | null, mensaje = 'Guardado.') {
    setAviso(error ? error.message : mensaje)
    cargar()
  }
  async function editar(cambio: Record<string, unknown>) {
    const { error } = await supabase!.rpc('editar_lead', { d: { lead_id: id, ...cambio } })
    await listo(error)
  }

  function cambiarEtapa(valor: Etapa, motivo?: string) {
    const nombre = (e: Etapa) => ETAPAS.find(([k]) => k === e)![1]
    if (valor === 'perdido' && !motivo) return setPerdiendo(true)
    if (valor === 'ganado' && !window.confirm(`¿Confirmás la venta a ${lead.cliente}?`)) return
    setPerdiendo(false)
    void editar({ que: 'etapa', valor, motivo, historial: `${nombre(lead.etapa)} → ${nombre(valor)}${motivo ? ` (${motivo})` : ''}` })
  }

  function guardarAuto(a: AutoLead) {
    void editar({ que: 'auto', marca: a.marca, modelo: a.modelo, anio: a.anio, unidad_id: a.unidad_id })
  }

  function guardarPresupuesto(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const texto = String(d.get('monto')).trim()
    const monto = leerNumero(texto)
    if (texto && (monto === null || monto < 0)) return setAviso('El presupuesto no es válido.')
    void editar({ que: 'presupuesto', monto: monto === null ? '' : String(monto), moneda: d.get('moneda') })
  }

  async function guardarDni(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const dni = String(new FormData(e.currentTarget).get('dni')).replace(/\D/g, '')
    if (dni && (dni.length < 6 || dni.length > 9)) return setAviso('El DNI debe tener entre 6 y 9 números.')
    const { error } = await supabase!.from('clientes').update({ dni: dni || null }).eq('id', f.clientes.id)
    await listo(error, dni ? 'DNI guardado.' : 'DNI borrado.')
  }

  async function agregarAuto(a: AutoLead) {
    const texto = (v: string) => v.trim() || null
    if (!texto(a.marca) && !texto(a.modelo)) return setAviso('Escribí al menos la marca o el modelo, o elegí una unidad del stock.')
    const { error } = await supabase!.from('lead_autos').insert({
      agencia_id: f.agencia_id, lead_id: id, marca: texto(a.marca), modelo: texto(a.modelo), anio: texto(a.anio) ? Number(a.anio) : null, unidad_id: a.unidad_id,
    })
    await listo(error, 'Vehículo agregado.')
  }

  async function quitarAuto(autoId: string) {
    const { error } = await supabase!.from('lead_autos').delete().eq('id', autoId)
    await listo(error, 'Vehículo quitado.')
  }

  function guardarTemperatura(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const valor = (d.get('valor') as Temperatura | '') || null
    const motivo = String(d.get('motivo')).trim()
    void editar({
      que: 'temperatura', valor, motivo,
      historial: valor ? `Temperatura manual: ${TEMPERATURA[valor]} (${motivo})` : 'Temperatura vuelve a automática',
    })
  }

  async function agregarTarea(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const { error } = await supabase!.from('tareas').insert({
      agencia_id: f.agencia_id, lead_id: id, tipo: d.get('tipo'), vence_en: new Date(String(d.get('vence'))).toISOString(),
    })
    await listo(error, 'Tarea agregada.')
  }

  async function cancelarTarea(tarea: string) {
    const { error } = await supabase!.from('tareas').update({ estado: 'cancelada' }).eq('id', tarea)
    await listo(error, 'Tarea cancelada.')
  }

  const historial = [...(f.actividades as { id: string; tipo: string; resultado: string; nota: string | null; es_sistema: boolean; por: string | null; creada_en: string }[])]
    .sort((a, b) => b.creada_en.localeCompare(a.creada_en))

  return (
    <>
      <div className="fondo">
        <div className="hoja" role="dialog" aria-modal="true" aria-label="Ficha del lead">
          <div className="fila">
            <div>
              <h1>{lead.cliente}</h1>
              <div className="sub">{telefono}{f.clientes.dni && ` · DNI ${f.clientes.dni}`}{f.clientes.email && ` · ${f.clientes.email}`}</div>
              <div className="sub">{lead.auto}{lead.otrosAutos.length > 0 && ` +${lead.otrosAutos.length}`}{f.presupuesto && ` · ${f.presupuesto}`}</div>
            </div>
            <button className="btn sm" onClick={cerrar}>Cerrar</button>
          </div>

          {aviso && <div className="notice" role="status">{aviso}</div>}

          {abierto && (
            <>
              <button className="btn p big" onClick={() => { setAviso(''); setRegistrando(true) }}>Registrar qué pasó</button>
              <div className="grilla">
                <a className="btn" href={`https://wa.me/${numeroWhatsApp(telefono)}`} target="_blank" rel="noopener">WhatsApp</a>
                <a className="btn" href={`tel:${telefono}`}>Llamar</a>
              </div>
              <div className="notice">
                {proxima
                  ? <span className={proxima.vence_en < new Date() ? 'tag late' : ''}>Próxima tarea: <b>{proxima.tipo}</b> · {fechaHora(proxima.vence_en)}</span>
                  : <span className="tag late">Sin próxima tarea</span>}
              </div>
            </>
          )}

          <div className="fila">
            <span className={`pill t-${temp}`}>{TEMPERATURA[temp]} · {score.score}/100{lead.temperatura_manual && ' · manual'}</span>
          </div>
          <label>
            Etapa
            <select value={perdiendo ? 'perdido' : lead.etapa} onChange={(e) => cambiarEtapa(e.target.value as Etapa)}>
              {ETAPAS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select>
          </label>
          {perdiendo && (
            <label>
              Motivo de pérdida
              <select defaultValue="" onChange={(e) => cambiarEtapa('perdido', e.target.value)}>
                <option value="" disabled>Elegí…</option>
                {MOTIVOS.map((m) => <option key={m}>{m}</option>)}
              </select>
              <button type="button" className="btn sm" onClick={() => setPerdiendo(false)}>Cancelar</button>
            </label>
          )}
          {f.motivo_perdida && <div className="sub">Motivo de pérdida: {f.motivo_perdida}</div>}

          <div className="titulo">Vehículo de interés</div>
          {unidad && (
            <div className="notice">
              <span>En stock: <b>{tituloUnidad(unidad)}</b> · <span className={`etiqueta ${unidad.estado}`}>{ESTADOS_UNIDAD_TXT[unidad.estado]}</span></span>
              {unidad.estado === 'vendida' && lead.etapa !== 'ganado' && <span>⚠ Esta unidad ya se vendió.</span>}
              {unidad.estado === 'reservada' && lead.etapa !== 'reservado' && <span>⚠ Esta unidad está reservada por otro cliente.</span>}
              {abierto && otrosAbiertos > 0 && <span>Hay {otrosAbiertos} {otrosAbiertos === 1 ? 'otro cliente' : 'otros clientes'} con la misma unidad.</span>}
            </div>
          )}
          {unidad && abierto && unidad.estado !== 'vendida' && (
            <a className="btn" target="_blank" rel="noopener"
              href={enlaceCompartir(mensajeCompartir(unidad, unidad.publicada && tienda ? `${window.location.origin}${rutaTienda(tienda.slug, unidad.id)}` : null, tienda?.mostrar_precios ?? true), telefono)}>
              Enviarle esta unidad por WhatsApp
            </a>
          )}
          <EditorAuto key={`${f.marca}|${f.modelo}|${f.anio}|${f.unidad_id}`} inicial={autoInicial(f, unidad)} boton="Guardar vehículo" guardar={guardarAuto} />

          <div className="titulo">Otros vehículos que le interesan</div>
          {lead.otrosAutos.map((a) => (
            <div className="linea" key={a.id}>
              <span>{a.texto}{a.delStock && <> <span className="etiqueta">del stock</span></>}</span>
              <button type="button" className="btn sm" aria-label={`Quitar ${a.texto}`} onClick={() => void quitarAuto(a.id)}>✕</button>
            </div>
          ))}
          <EditorAuto key={lead.otrosAutos.length} inicial={AUTO_LEAD_VACIO} boton="Agregar auto" etiqueta=" del otro auto" guardar={(a) => void agregarAuto(a)} />

          <QueBusca leadId={id} telefono={telefono} tienda={tienda} cerrado={!abierto} />

          <div className="titulo">Presupuesto</div>
          <form className="f" onSubmit={guardarPresupuesto} key={`${f.presupuesto_monto}|${f.presupuesto_moneda}`}>
            <div className="grilla">
              <input name="monto" inputMode="numeric" placeholder="Ej. 15000" aria-label="Presupuesto" defaultValue={f.presupuesto_monto ?? ''} />
              <select name="moneda" aria-label="Moneda" defaultValue={f.presupuesto_moneda ?? 'USD'}>
                <option value="USD">Dólares (USD)</option><option value="ARS">Pesos ($)</option>
              </select>
            </div>
            {f.presupuesto && !f.presupuesto_monto && <div className="sub">Texto cargado antes: "{f.presupuesto}". Si ponés el monto, el sistema lo puede usar.</div>}
            <button className="btn sm">Guardar presupuesto</button>
          </form>

          <div className="titulo">DNI del cliente (opcional)</div>
          <form className="f" onSubmit={guardarDni} key={f.clientes.dni ?? 'sin'}>
            <input name="dni" inputMode="numeric" placeholder="Solo números" aria-label="DNI" defaultValue={f.clientes.dni ?? ''} />
            <button className="btn sm">Guardar DNI</button>
          </form>

          <div className="titulo">Crédito</div>
          <div className="chips">
            {CREDITOS.map(([k, n]) => (
              <button key={k} type="button" className="chip" aria-pressed={lead.credito === k}
                onClick={() => {
                  const valor = lead.credito === k ? null : k
                  void editar({ que: 'credito', valor, historial: `Crédito: ${valor ? n : 'sin clasificar'}` })
                }}>{n}</button>
            ))}
          </div>
          <div className="sub">Es una primera impresión: la aprobación la decide quien evalúa los créditos.</div>

          <details>
            <summary>Por qué este puntaje</summary>
            <div className="linea"><span>Punto de partida</span><span>+10</span></div>
            {(f.eventos_score as { senal: Senal; creado_en: string }[]).map((e, i) => (
              <div className="linea" key={i}>
                <span>{SENALES[e.senal]} <span className="sub">{fechaHora(new Date(e.creado_en))}</span></span>
                <span>{e.senal === 'yacompro' ? '→ 0' : `${config.puntos[e.senal] > 0 ? '+' : ''}${config.puntos[e.senal]}`}</span>
              </div>
            ))}
            {score.bajaPorInactividad > 0 && <div className="linea"><span>Sin contacto</span><span>−{score.bajaPorInactividad}</span></div>}
          </details>

          {abierto && (
            <details>
              <summary>Cambiar la temperatura</summary>
              {f.temperatura_manual && (
                <div className="sub">Manual, por {quien(f.temperatura_manual_por)}: {f.temperatura_manual_motivo}</div>
              )}
              <form className="f" onSubmit={guardarTemperatura}>
                <label>
                  Temperatura
                  <select name="valor" defaultValue={f.temperatura_manual ?? ''}>
                    <option value="">Automática (según score)</option>
                    <option value="frio">Frío</option><option value="tibio">Tibio</option><option value="caliente">Caliente</option>
                  </select>
                </label>
                <label>Motivo<input name="motivo" placeholder="Obligatorio si es manual" /></label>
                <button className="btn">Aplicar</button>
              </form>
            </details>
          )}

          <details>
            <summary>Tareas ({lead.tareas.length})</summary>
            {[...lead.tareas].sort((a, b) => b.vence_en.getTime() - a.vence_en.getTime()).map((t) => (
              <div className="linea" key={t.id}>
                <span>{t.tipo} · {fechaHora(t.vence_en)} · {t.estado}</span>
                {t.estado === 'pendiente' && <button className="btn sm" onClick={() => cancelarTarea(t.id)}>Cancelar</button>}
              </div>
            ))}
            {abierto && (
              <form className="f" onSubmit={agregarTarea}>
                <label>Nueva tarea<select name="tipo">{TIPOS_TAREA.map((t) => <option key={t}>{t}</option>)}</select></label>
                <label>Fecha y hora<input type="datetime-local" name="vence" defaultValue={manana10()} required /></label>
                <button className="btn">Agregar tarea</button>
              </form>
            )}
          </details>

          <details>
            <summary>Datos del lead</summary>
            <div className="sub">
              Origen: {f.origen} (primera fuente: {f.primera_fuente ?? f.origen})<br />
              Vendedor: {quien(f.vendedor_id)}<br />
              Pago: {f.forma_pago ?? '—'}{f.entrega_usado && ' · Entrega usado'}<br />
              Cargado: {fechaHora(new Date(f.creado_en))}
            </div>
          </details>

          <details>
            <summary>Historial ({historial.length})</summary>
            {historial.map((a) => (
              <div className="evento" key={a.id}>
                <b>{a.tipo}</b>{!a.es_sistema && ` · ${a.resultado}`} <span className="sub">{fechaHora(new Date(a.creada_en))} · {quien(a.por)}</span>
                <div>{a.nota}</div>
              </div>
            ))}
          </details>
        </div>
      </div>
      {registrando && (
        <Registrar lead={lead} config={config} otrosAutos={lead.otrosAutos} cerrar={() => setRegistrando(false)}
          guardado={(m) => { setRegistrando(false); setAviso(m); cargar() }} />
      )}
    </>
  )
}
