import type { Dispatch, SetStateAction } from 'react'
import {
  conEstado, CREDITO_SUB, CUANDO, DETALLES, ESTADOS, MEDIOS, MOTIVOS, NOMBRE_SUB, puntaje, type FormRegistro,
} from './dominio/armarRegistro'
import { SUBS } from './dominio/registrar'
import type { ConfigScore, Lead } from './dominio/tipos'

// Los 5 estados y todo lo que depende de ellos. Lo usan "Registrar" y "Nuevo lead".
export default function RegistroCampos({ lead, config, form, setForm, hayOtras = false, autos = [] }: {
  lead: Lead & { auto?: string; autoPrincipal?: string }
  config: ConfigScore
  form: FormRegistro
  setForm: Dispatch<SetStateAction<FormRegistro>>
  hayOtras?: boolean
  autos?: { id: string; texto: string }[]
}) {
  const { estado, sub } = form
  const poner = (c: Partial<FormRegistro>) => setForm((f) => ({ ...f, ...c }))
  const tenia = (s: string) => lead.senales.includes(s as never)
  const { antes, despues } = puntaje(lead, form, config)
  const compro = estado === 'cierre' && sub === 'compro'
  const cierra = estado === 'perdido' || compro

  const chip = (clave: string, texto: string, activo: boolean, alTocar: () => void, apagado = false) => (
    <button type="button" key={clave} className="chip" aria-pressed={activo} disabled={apagado} onClick={alTocar}>
      {texto}{apagado && ' ✓'}
    </button>
  )
  const alternar = (d: (typeof DETALLES)[number][0]) =>
    poner({ detalles: form.detalles.includes(d) ? form.detalles.filter((x) => x !== d) : [...form.detalles, d] })

  return (
    <>
      <div className="estados">
        {ESTADOS.map(([k, t]) => (
          <button type="button" key={k} className="pick estado" aria-pressed={estado === k} onClick={() => setForm((f) => conEstado(f, k))}>{t}</button>
        ))}
      </div>

      {estado && SUBS[estado] && (
        <div className="grilla">
          {SUBS[estado]!.map((s) => (
            <button type="button" key={s} className="pick" aria-pressed={sub === s} onClick={() => setForm((f) => conEstado(f, estado, s))}>{NOMBRE_SUB[s]}</button>
          ))}
        </div>
      )}

      {compro && autos.length > 0 && (
        <label>
          ¿Cuál compró?
          <select value={form.autoVendido} onChange={(e) => poner({ autoVendido: e.target.value })}>
            <option value="">El principal ({lead.autoPrincipal ?? lead.auto})</option>
            {autos.map((a) => <option key={a.id} value={a.id}>{a.texto}</option>)}
          </select>
        </label>
      )}

      {estado === 'perdido' && (
        <select aria-label="Motivo de pérdida" value={form.motivo} onChange={(e) => poner({ motivo: e.target.value })}>
          <option value="">Elegí el motivo…</option>
          {MOTIVOS.map((m) => <option key={m}>{m}</option>)}
        </select>
      )}

      {estado && estado !== 'perdido' && estado !== 'sinresp' && !compro && (
        <>
          <div className="chips">
            {chip('usado', 'Deja usado', form.usado, () => poner({ usado: !form.usado }), tenia('usado'))}
            {chip('credito', 'Con crédito', form.conCredito, () => poner({ creditoTocado: true, conCredito: !form.conCredito }))}
          </div>
          {form.conCredito && (
            <div className="chips">
              {CREDITO_SUB.map(([k, t]) => chip(k, t, form.subCredito === k, () => poner({ creditoTocado: true, subCredito: k })))}
            </div>
          )}
        </>
      )}

      {estado && <div className="fila"><span>Score</span><b>{antes} → {despues}</b></div>}

      {estado && !cierra && (
        <>
          <div className="titulo">¿Cuándo seguimos?</div>
          <div className="chips">
            {CUANDO.map(([k, t]) => chip(k, t, form.cuando === k, () => poner({ cuando: k })))}
            {hayOtras && chip('ninguna', 'Sin nueva tarea', form.cuando === 'ninguna', () => poner({ cuando: 'ninguna' }))}
          </div>
          {form.cuando === 'otra' && <input type="datetime-local" aria-label="Fecha y hora" value={form.fecha} onChange={(e) => poner({ fecha: e.target.value })} />}
        </>
      )}

      <input placeholder="Nota (opcional)" aria-label="Nota" value={form.nota} onChange={(e) => poner({ nota: e.target.value })} />

      <details>
        <summary>+ Más detalles</summary>
        <div className="f">
          {estado && estado !== 'perdido' && estado !== 'sinresp' && (
            <div className="chips">
              {DETALLES.map(([k, t]) => chip(k, t, form.detalles.includes(k) || tenia(k), () => alternar(k), tenia(k)))}
            </div>
          )}
          <div className="titulo">Por qué medio</div>
          <div className="chips">{MEDIOS.map((v) => chip(v, v, form.via === v, () => poner({ via: v })))}</div>
        </div>
      </details>
    </>
  )
}
