import { useState } from 'react'
import { supabase } from './supabase'
import { CREDITOS, MOTIVOS } from './textos'
import { proximaTarea } from './dominio/paraHoy'
import {
  aplicarRegistro, cambiarEtapa, planDeRegistro, SUBS,
  type Cuando, type Detalle, type Entrada, type Estado, type Sub,
} from './dominio/registrar'
import { calcularScore } from './dominio/score'
import { ETAPAS, type ConfigScore, type Credito, type Lead } from './dominio/tipos'

const ESTADOS: [Estado, string][] = [
  ['sinresp', 'Sin respuesta'], ['charla', 'En charla / Cotizando'], ['visita', 'Visita / Test drive'],
  ['cierre', 'Cerrado / Señado'], ['perdido', 'Perdido'],
]
const NOMBRE_SUB: Record<Sub, string> = { agendada: 'Agendada', vino: 'Ya vino', seno: 'Señó', compro: 'Compró' }
const DETALLES: [Detalle, string][] = [['precio', 'Pidió precio'], ['presupuesto', 'Dio presupuesto'], ['oferta', 'Hizo una oferta']]
const CREDITO_SUB: [Credito, string][] = [['porevaluar', 'A evaluar'], ['califica', 'Califica'], ['no', 'No califica']]
const CUANDO: [Cuando, string][] = [['h3', '3 hs'], ['manana', 'Mañana'], ['d3', '3 días'], ['sem', '1 sem'], ['otra', 'Otra fecha']]
const MEDIOS = ['WhatsApp', 'Llamada', 'En persona', 'Email']

function alas10(dias: number) {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  d.setHours(10, 0, 0, 0)
  return d
}
const paraInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const nombreEtapa = (e: string) => ETAPAS.find(([k]) => k === e)![1]
const etiquetaEstado = (e: Entrada) =>
  e.estado === 'perdido' ? `Perdido: ${e.motivo}`
  : e.sub ? { agendada: 'Visita agendada', vino: 'Ya vino a la visita', seno: 'Señó', compro: 'Compró' }[e.sub]
  : ESTADOS.find(([k]) => k === e.estado)![1]

export default function Registrar({ lead, config, cerrar, guardado }: {
  lead: Lead & { id: string; cliente: string; auto: string }
  config: ConfigScore
  cerrar: () => void
  guardado: (mensaje: string) => void
}) {
  const tarea = proximaTarea(lead)
  const hayOtras = lead.tareas.filter((t) => t.estado === 'pendiente').length > 1
  const tenia = (s: string) => lead.senales.includes(s as never)

  const [estado, setEstado] = useState<Estado | null>(null)
  const [sub, setSub] = useState<Sub | null>(null)
  const [detalles, setDetalles] = useState<Detalle[]>([])
  const [usado, setUsado] = useState(tenia('usado'))
  const [conCredito, setConCredito] = useState(lead.credito !== null && lead.credito !== 'noneeds')
  const [creditoTocado, setCreditoTocado] = useState(false)
  const [subCredito, setSubCredito] = useState<Credito>(
    lead.credito === 'no' ? 'no' : lead.credito === 'porevaluar' || !lead.credito ? 'porevaluar' : 'califica')
  const [motivo, setMotivo] = useState('')
  const [cuando, setCuando] = useState<Cuando>('manana')
  const [fecha, setFecha] = useState(() => paraInput(alas10(1)))
  const [via, setVia] = useState('WhatsApp')
  const [nota, setNota] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const entrada: Entrada = { estado: estado ?? 'charla', sub, detalles, usado, conCredito, motivo }
  const plan = planDeRegistro(entrada)
  const cierra = estado === 'perdido' || (estado === 'cierre' && sub === 'compro')
  const marcas = estado ? plan.marcas : []
  const antes = calcularScore(lead, config).score
  const despues = marcas.length ? calcularScore(aplicarRegistro(lead, marcas), config).score : antes

  function elegir(e: Estado, s: Sub | null = null) {
    setEstado(e)
    setSub(s)
    setAviso('')
    const p = planDeRegistro({ ...entrada, estado: e, sub: s })
    setCuando(p.cuando)
    if (p.cuando === 'otra') setFecha(paraInput(alas10(1)))
  }

  function vence(): Date | null {
    if (cierra || cuando === 'ninguna') return null
    if (cuando === 'h3') return new Date(Date.now() + 3 * 3600e3)
    if (cuando === 'otra') return fecha ? new Date(fecha) : null
    return alas10(cuando === 'manana' ? 1 : cuando === 'd3' ? 3 : 7)
  }

  function creditoFinal(): Credito | null {
    if (!creditoTocado) return lead.credito
    if (!conCredito) return null
    // Si ya estaba precisado como financiera o propio, no se pierde ese dato.
    return subCredito === 'califica' && (lead.credito === 'financiera' || lead.credito === 'propio') ? lead.credito : subCredito
  }

  async function guardar() {
    if (!estado) return setAviso('Tocá qué pasó')
    if (!plan.completo) return setAviso(estado === 'perdido' ? 'Elegí el motivo' : 'Elegí una de las dos opciones')
    const proxima = vence()
    if (!cierra && cuando === 'otra' && !proxima) return setAviso('Elegí la fecha del próximo contacto')

    if (cierra && !window.confirm(plan.resultado === 'ganado'
      ? `¿Confirmás la venta a ${lead.cliente}?`
      : `¿Cerrar a ${lead.cliente} como perdido?`)) return

    const registrado = plan.marcas.length ? aplicarRegistro(lead, plan.marcas) : lead
    const nuevo = plan.resultado ? cambiarEtapa(registrado, plan.resultado) : registrado
    const senales = [...nuevo.senales]
    for (const s of lead.senales) senales.splice(senales.indexOf(s), 1)

    const credito = creditoFinal()
    const frases = [
      etiquetaEstado(entrada),
      ...detalles.map((d) => DETALLES.find(([k]) => k === d)![1]),
      usado && !tenia('usado') ? 'Quiere dejar un usado' : '',
      conCredito && creditoTocado ? `Crédito: ${CREDITO_SUB.find(([k]) => k === subCredito)![1]}` : '',
      nota.trim(),
    ]

    setOcupado(true)
    setAviso('')
    const { error } = await supabase!.rpc('registrar_actividad', {
      d: {
        lead_id: lead.id,
        via,
        resultado: !plan.marcas.length ? 'Solo nota' : plan.marcas.includes('noresp') ? 'Sin respuesta' : 'Contactó',
        nota: frases.filter(Boolean).join('. '),
        motivo_perdida: plan.resultado === 'perdido' ? motivo : null,
        senales,
        etapa: nuevo.etapa,
        cambio_etapa: `${nombreEtapa(lead.etapa)} → ${nombreEtapa(nuevo.etapa)}`,
        credito,
        credito_nombre: CREDITOS.find(([k]) => k === credito)?.[1] ?? null,
        tarea_hecha: tarea?.id ?? null,
        proxima_tipo: plan.tarea ?? 'Llamar',
        proxima_vence: proxima?.toISOString() ?? null,
      },
    })
    setOcupado(false)
    if (error) return setAviso(error.message)
    guardado(plan.resultado === 'ganado' ? '¡Venta concretada! 🎉' : plan.resultado === 'perdido' ? 'Lead cerrado como perdido.' : `Guardado. Score ${antes} → ${despues}`)
  }

  const chip = (clave: string, texto: string, activo: boolean, alTocar: () => void, apagado = false) => (
    <button type="button" key={clave} className="chip" aria-pressed={activo} disabled={apagado} onClick={alTocar}>
      {texto}{apagado && ' ✓'}
    </button>
  )
  const alternar = (d: Detalle) => setDetalles(detalles.includes(d) ? detalles.filter((x) => x !== d) : [...detalles, d])

  return (
    <div className="fondo">
      <div className="hoja" role="dialog" aria-modal="true" aria-label="Registrar qué pasó">
        <div className="fila">
          <div>
            <h1>¿Qué pasó con {lead.cliente.split(' ')[0]}?</h1>
            <div className="sub">{lead.auto}{tarea && ' · se marca la tarea como hecha'}</div>
          </div>
          <button className="btn sm" onClick={cerrar}>Cerrar</button>
        </div>

        <div className="estados">
          {ESTADOS.map(([k, t]) => (
            <button type="button" key={k} className="pick estado" aria-pressed={estado === k} onClick={() => elegir(k)}>{t}</button>
          ))}
        </div>

        {estado && SUBS[estado] && (
          <div className="grilla">
            {SUBS[estado]!.map((s) => (
              <button type="button" key={s} className="pick" aria-pressed={sub === s} onClick={() => elegir(estado, s)}>{NOMBRE_SUB[s]}</button>
            ))}
          </div>
        )}

        {estado === 'perdido' && (
          <select aria-label="Motivo de pérdida" value={motivo} onChange={(e) => setMotivo(e.target.value)}>
            <option value="">Elegí el motivo…</option>
            {MOTIVOS.map((m) => <option key={m}>{m}</option>)}
          </select>
        )}

        {estado && estado !== 'perdido' && estado !== 'sinresp' && !(estado === 'cierre' && sub === 'compro') && (
          <>
            <div className="chips">
              {chip('usado', 'Deja usado', usado, () => setUsado(!usado), tenia('usado'))}
              {chip('credito', 'Con crédito', conCredito, () => { setCreditoTocado(true); setConCredito(!conCredito) })}
            </div>
            {conCredito && (
              <div className="chips">
                {CREDITO_SUB.map(([k, t]) => chip(k, t, subCredito === k, () => { setCreditoTocado(true); setSubCredito(k) }))}
              </div>
            )}
          </>
        )}

        {estado && (
          <div className="fila"><span>Score</span><b>{antes} → {despues}</b></div>
        )}

        {estado && !cierra && (
          <>
            <div className="titulo">¿Cuándo seguimos?</div>
            <div className="chips">
              {CUANDO.map(([k, t]) => chip(k, t, cuando === k, () => setCuando(k)))}
              {hayOtras && chip('ninguna', 'Sin nueva tarea', cuando === 'ninguna', () => setCuando('ninguna'))}
            </div>
            {cuando === 'otra' && <input type="datetime-local" aria-label="Fecha y hora" value={fecha} onChange={(e) => setFecha(e.target.value)} />}
          </>
        )}

        <input placeholder="Nota (opcional)" aria-label="Nota" value={nota} onChange={(e) => setNota(e.target.value)} />

        <details>
          <summary>+ Más detalles</summary>
          <div className="f">
            {estado && estado !== 'perdido' && estado !== 'sinresp' && (
              <div className="chips">
                {DETALLES.map(([k, t]) => chip(k, t, detalles.includes(k) || tenia(k), () => alternar(k), tenia(k)))}
              </div>
            )}
            <div className="titulo">Por qué medio</div>
            <div className="chips">{MEDIOS.map((v) => chip(v, v, via === v, () => setVia(v)))}</div>
          </div>
        </details>

        {aviso && <div className="notice" role="alert">{aviso}</div>}
        <div className="pie-fijo">
          <button className="btn p big" onClick={guardar} disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </div>
  )
}
