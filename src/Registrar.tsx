import { useState } from 'react'
import { supabase } from './supabase'
import { proximaTarea } from './dominio/paraHoy'
import { aplicarRegistro, cambiarEtapa, tipoDeTarea, type Marca } from './dominio/registrar'
import { calcularScore } from './dominio/score'
import { ETAPAS, type ConfigScore, type Credito, type Lead } from './dominio/tipos'

const FRASES: [Marca, string][] = [
  ['precio', 'Pidió precio'], ['financ', 'Preguntó por financiación'], ['presupuesto', 'Dio su presupuesto'],
  ['usado', 'Quiere dejar un usado'], ['agendo', 'Agendó visita'], ['visita', 'Vino a ver el auto'],
  ['oferta', 'Hizo una oferta'], ['pospuso', 'Lo pospone'], ['descarto', 'Descartó el auto'], ['yacompro', 'Ya compró'],
]
const NOMBRE = Object.fromEntries([['contacto', 'Hablamos'], ['noresp', 'No respondió'], ...FRASES]) as Record<Marca, string>
const CREDITOS: [Credito, string][] = [
  ['noneeds', 'No necesita'], ['porevaluar', 'Por evaluar'], ['financiera', 'Parece calificar · financiera'],
  ['propio', 'Parece calificar · crédito propio'], ['no', 'No califica'],
]
type Cuando = 'h3' | 'manana' | 'd3' | 'sem' | 'otra' | 'ninguna'
type Resultado = 'reservado' | 'ganado' | 'perdido'
const RESULTADOS: [Resultado, string][] = [['reservado', 'Señó / reservó'], ['ganado', 'Venta concretada ✅'], ['perdido', 'No compra']]
const MOTIVOS = ['Precio', 'Compró en otro lado', 'Sin financiación', 'No responde', 'Ya compró', 'Otro']
const CUANDO: [Cuando, string][] = [['h3', 'En 3 horas'], ['manana', 'Mañana'], ['d3', 'En 3 días'], ['sem', 'En 1 semana'], ['otra', 'Otra fecha']]

function alas10(dias: number) {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  d.setHours(10, 0, 0, 0)
  return d
}
const paraInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const nombreEtapa = (e: string) => ETAPAS.find(([k]) => k === e)![1]

export default function Registrar({ lead, config, cerrar, guardado }: {
  lead: Lead & { id: string; cliente: string; auto: string }
  config: ConfigScore
  cerrar: () => void
  guardado: (mensaje: string) => void
}) {
  const tarea = proximaTarea(lead)
  const hayOtras = lead.tareas.filter((t) => t.estado === 'pendiente').length > 1
  const [marcas, setMarcas] = useState<Marca[]>([])
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [motivo, setMotivo] = useState('')
  const [cuando, setCuando] = useState<Cuando>('manana')
  const [fecha, setFecha] = useState(() => paraInput(alas10(1)))
  const [credito, setCredito] = useState<Credito | null>(lead.credito)
  const [via, setVia] = useState('WhatsApp')
  const [nota, setNota] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  function tocar(m: Marca) {
    // "Ya compró" propone cerrarlo como perdido.
    if (m === 'yacompro') {
      const marcando = !marcas.includes(m)
      setResultado(marcando ? 'perdido' : null)
      setMotivo(marcando ? 'Ya compró' : '')
    }
    if (marcas.includes(m)) return setMarcas(marcas.filter((x) => x !== m))
    if (m === 'noresp') return setMarcas(['noresp'])
    const nuevas = [...marcas.filter((x) => x !== 'noresp'), m]
    if (!nuevas.includes('contacto')) nuevas.unshift('contacto')
    setMarcas(nuevas)
    if (m === 'agendo') setCuando('otra')
  }

  const cierra = resultado === 'ganado' || resultado === 'perdido'
  const antes = calcularScore(lead, config).score
  const despues = marcas.length ? calcularScore(aplicarRegistro(lead, marcas), config).score : antes

  function vence(): Date | null {
    if (cierra || cuando === 'ninguna') return null
    if (cuando === 'h3') return new Date(Date.now() + 3 * 3600e3)
    if (cuando === 'otra') return fecha ? new Date(fecha) : null
    return alas10(cuando === 'manana' ? 1 : cuando === 'd3' ? 3 : 7)
  }

  async function guardar() {
    if (!marcas.length && !resultado) return setAviso('Tocá qué pasó o elegí un resultado')
    if (resultado === 'perdido' && !motivo) return setAviso('Elegí el motivo')
    const proxima = vence()
    if (!cierra && cuando === 'otra' && !proxima) return setAviso('Elegí la fecha de la próxima tarea')

    if (cierra && !window.confirm(resultado === 'ganado'
      ? `¿Confirmás la venta a ${lead.cliente}?`
      : `¿Cerrar a ${lead.cliente} como perdido?`)) return

    // Si solo se elige un resultado, no se suman señales.
    const registrado = marcas.length ? aplicarRegistro(lead, marcas) : lead
    const nuevo = resultado ? cambiarEtapa(registrado, resultado) : registrado
    const senales = [...nuevo.senales]
    for (const s of lead.senales) senales.splice(senales.indexOf(s), 1)

    setOcupado(true)
    setAviso('')
    const { error } = await supabase!.rpc('registrar_actividad', {
      d: {
        lead_id: lead.id,
        via,
        resultado: !marcas.length ? 'Solo nota' : marcas.includes('noresp') ? 'Sin respuesta' : 'Contactó',
        nota: [marcas.map((m) => NOMBRE[m]).join(', '), RESULTADOS.find(([k]) => k === resultado)?.[1], nota.trim()].filter(Boolean).join('. '),
        motivo_perdida: resultado === 'perdido' ? motivo : null,
        senales,
        etapa: nuevo.etapa,
        cambio_etapa: `${nombreEtapa(lead.etapa)} → ${nombreEtapa(nuevo.etapa)}`,
        credito,
        credito_nombre: CREDITOS.find(([k]) => k === credito)?.[1] ?? null,
        tarea_hecha: tarea?.id ?? null,
        proxima_tipo: tipoDeTarea(marcas),
        proxima_vence: proxima?.toISOString() ?? null,
      },
    })
    setOcupado(false)
    if (error) return setAviso(error.message)
    guardado(resultado === 'ganado' ? '¡Venta concretada! 🎉' : resultado === 'perdido' ? 'Lead cerrado como perdido.' : `Guardado. Score ${antes} → ${despues}`)
  }

  // Lo que ya se registró antes no se puede volver a marcar.
  const boton = (m: Marca, texto: string) => {
    const ya = m !== 'contacto' && m !== 'noresp' && lead.senales.includes(m)
    return (
      <button type="button" key={m} className="pick" disabled={ya} aria-pressed={ya || marcas.includes(m)} onClick={() => tocar(m)}>
        {texto}{ya && ' ✓'}
      </button>
    )
  }
  const chip = (clave: string, texto: string, activo: boolean, alTocar: () => void) => (
    <button type="button" key={clave} className="chip" aria-pressed={activo} onClick={alTocar}>{texto}</button>
  )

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
        <div className="grilla">{boton('contacto', 'Hablamos')}{boton('noresp', 'No respondió')}</div>
        <div className="titulo">Qué dijo o hizo</div>
        <div className="grilla">{FRASES.map(([m, t]) => boton(m, t))}</div>
        <div className="fila"><span>Score</span><b>{antes} → {despues}</b></div>
        <div className="titulo">Resultado (opcional)</div>
        <div className="chips">
          {RESULTADOS.filter(([k]) => !(k === 'reservado' && lead.etapa === 'reservado'))
            .map(([k, t]) => chip(k, t, resultado === k, () => setResultado(resultado === k ? null : k)))}
        </div>
        {resultado === 'perdido' && (
          <select aria-label="Motivo de pérdida" value={motivo} onChange={(e) => setMotivo(e.target.value)}>
            <option value="">Elegí el motivo…</option>
            {MOTIVOS.map((m) => <option key={m}>{m}</option>)}
          </select>
        )}
        {!cierra && (
          <>
            <div className="titulo">¿Cuándo seguimos?</div>
            <div className="chips">
              {CUANDO.map(([k, t]) => chip(k, t, cuando === k, () => setCuando(k)))}
              {hayOtras && chip('ninguna', 'Sin nueva tarea', cuando === 'ninguna', () => setCuando('ninguna'))}
            </div>
            {cuando === 'otra' && <input type="datetime-local" aria-label="Fecha y hora" value={fecha} onChange={(e) => setFecha(e.target.value)} />}
          </>
        )}
        <div className="titulo">Crédito</div>
        <div className="chips">{CREDITOS.map(([k, t]) => chip(k, t, credito === k, () => setCredito(credito === k ? null : k)))}</div>
        <div className="titulo">Por qué medio</div>
        <div className="chips">{['WhatsApp', 'Llamada', 'En persona', 'Email'].map((v) => chip(v, v, via === v, () => setVia(v)))}</div>
        <input placeholder="Nota (opcional)" aria-label="Nota" value={nota} onChange={(e) => setNota(e.target.value)} />
        {aviso && <div className="notice" role="alert">{aviso}</div>}
        <button className="btn p big" onClick={guardar} disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </div>
  )
}
