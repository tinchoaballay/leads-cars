import { useState } from 'react'
import { supabase } from './supabase'
import RegistroCampos from './RegistroCampos'
import { proximaTarea } from './dominio/paraHoy'
import { armarRegistro, registroInicial } from './dominio/armarRegistro'
import type { ConfigScore, Lead } from './dominio/tipos'

export default function Registrar({ lead, config, otrosAutos = [], cerrar, guardado }: {
  lead: Lead & { id: string; cliente: string; auto: string; autoPrincipal?: string }
  config: ConfigScore
  otrosAutos?: { id: string; texto: string }[]
  cerrar: () => void
  guardado: (mensaje: string) => void
}) {
  const tarea = proximaTarea(lead)
  const [form, setForm] = useState(() => registroInicial(lead))
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function guardar() {
    const r = armarRegistro(lead, form, config, lead.cliente)
    if ('error' in r) return setAviso(r.error)
    if (r.confirmar && !window.confirm(r.confirmar)) return

    setOcupado(true)
    setAviso('')
    const { error } = await supabase!.rpc('registrar_actividad', {
      d: { ...r.payload, lead_id: lead.id, tarea_hecha: tarea?.id ?? null },
    })
    setOcupado(false)
    if (error) return setAviso(error.message)
    guardado(r.resultado === 'ganado' ? '¡Venta concretada! 🎉' : r.resultado === 'perdido' ? 'Lead cerrado como perdido.' : `Guardado. Score ${r.antes} → ${r.despues}`)
  }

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
        <RegistroCampos lead={lead} config={config} form={form} setForm={setForm} autos={otrosAutos}
          hayOtras={lead.tareas.filter((t) => t.estado === 'pendiente').length > 1} />
        {aviso && <div className="notice" role="alert">{aviso}</div>}
        <div className="pie-fijo">
          <button className="btn p big" onClick={guardar} disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </div>
  )
}
