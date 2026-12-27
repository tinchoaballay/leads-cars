import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { supabase } from './supabase'
import { todo } from './todo'
import { armarReporte, type Contacto, type LeadReporte, type Persona, type Rango } from './dominio/reporte'
import { ETAPAS, type Etapa } from './dominio/tipos'

type Fila = {
  id: string; origen: string; vendedor_id: string | null; etapa: Etapa; motivo_perdida: string | null
  marca: string | null; modelo: string | null; anio: number | null
  creado_en: string; cerrado_en: string | null; primer_contacto_en: string | null; importado: boolean
  clientes: { nombre: string; telefono: string }
  tareas: { vence_en: string; estado: string }[]
}

const dia = (d: Date) => d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })

async function traer(r: Rango) {
  const db = supabase!
  const [filas, actividades, equipo] = await Promise.all([
    todo<Fila>((a, b) => db.from('leads')
      .select('id,origen,vendedor_id,etapa,motivo_perdida,marca,modelo,anio,creado_en,cerrado_en,primer_contacto_en,importado,clientes(nombre,telefono),tareas(vence_en,estado)')
      .order('creado_en').order('id').range(a, b) as unknown as PromiseLike<{ data: Fila[] | null; error: { message: string } | null }>),
    // Contactos: actividades cargadas por una persona (no notas ni cambios automáticos).
    todo<{ lead_id: string; por: string | null; creada_en: string }>((a, b) => db.from('actividades')
      .select('lead_id,por,creada_en')
      .eq('es_sistema', false).neq('tipo', 'Nota')
      .gte('creada_en', r.desde.toISOString()).lt('creada_en', r.hasta.toISOString())
      .order('creada_en').order('id').range(a, b)),
    todo<Persona>((a, b) => db.from('perfiles').select('id,nombre,rol').order('creado_en').range(a, b)),
  ])
  const leads: LeadReporte[] = filas.map((f) => ({
    id: f.id,
    cliente: f.clientes.nombre,
    telefono: f.clientes.telefono,
    auto: [f.marca, f.modelo, f.anio].filter(Boolean).join(' ') || '—',
    origen: f.origen,
    vendedorId: f.vendedor_id,
    etapa: f.etapa,
    motivoPerdida: f.motivo_perdida,
    creado_en: new Date(f.creado_en),
    importado: f.importado,
    cerrado_en: f.cerrado_en ? new Date(f.cerrado_en) : null,
    primer_contacto_en: f.primer_contacto_en ? new Date(f.primer_contacto_en) : null,
    tareasPendientes: f.tareas.filter((t) => t.estado === 'pendiente').map((t) => new Date(t.vence_en)),
  }))
  const contactos: Contacto[] = actividades.map((a) => ({ ...a, creada_en: new Date(a.creada_en) }))
  return { leads, contactos, equipo }
}

export async function descargarReporte(agencia: string, r: Rango) {
  const { leads, contactos, equipo } = await traer(r)
  const datos = armarReporte(leads, contactos, equipo, r)
  const ultimoDia = new Date(r.hasta.getTime() - 1)
  const periodo = dia(r.desde) === dia(ultimoDia) ? dia(r.desde) : `${dia(r.desde)} al ${dia(ultimoDia)}`
  const nombre = (id: string | null) => (id ? (equipo.find((p) => p.id === id)?.nombre ?? '—') : 'Sin asignar')
  const respuesta = datos.minutosRespuesta === null ? '—'
    : datos.minutosRespuesta < 90 ? `${datos.minutosRespuesta} min` : `${(datos.minutosRespuesta / 60).toFixed(1)} h`

  const doc = new jsPDF({ orientation: 'landscape' })
  doc.setFontSize(18)
  doc.text(`Reporte de leads · ${agencia}`, 14, 16)
  doc.setFontSize(10)
  doc.text(`Período: ${periodo}   ·   Generado el ${new Date().toLocaleString('es-AR')}`, 14, 23)

  let y = 30
  const tabla = (titulo: string, head: string[], body: (string | number)[][]) => {
    if (y > 170) { doc.addPage(); y = 16 }
    doc.setFontSize(12)
    doc.text(titulo, 14, y)
    autoTable(doc, {
      startY: y + 3,
      head: [head],
      body: body.length ? body : [[{ content: 'Sin datos en este período', colSpan: head.length }]],
      styles: { fontSize: 9 },
      headStyles: { fillColor: [27, 95, 209] },
      margin: { left: 14, right: 14 },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  }

  tabla('Resumen',
    ['Leads nuevos', 'Contactos registrados', 'Ventas', 'Perdidos', 'Conversión', 'Primera respuesta (prom.)'],
    [[datos.nuevos, datos.contactos, datos.ventas, datos.perdidos, datos.conversion === null ? '—' : `${datos.conversion}%`, respuesta]])
  tabla('Por vendedor',
    ['Vendedor', 'Leads recibidos', 'Contactos', 'Ventas', 'Tareas vencidas (hoy)'],
    datos.vendedores.map((v) => [v.nombre, v.recibidos, v.contactos, v.ventas, v.vencidas]))
  tabla('Leads nuevos por origen', ['Origen', 'Cantidad'], datos.origenes.map((o) => [...o]))
  tabla('Motivos de pérdida', ['Motivo', 'Cantidad'], datos.motivos.map((m) => [...m]))
  doc.addPage()
  y = 16
  tabla(`Detalle de leads con movimiento (${datos.detalle.length})`,
    ['Cliente', 'Teléfono', 'Vehículo', 'Origen', 'Vendedor', 'Cargado', 'Etapa actual', 'Motivo de pérdida'],
    datos.detalle.map((l) => [
      l.cliente, l.telefono, l.auto, l.origen, nombre(l.vendedorId), dia(l.creado_en),
      ETAPAS.find(([k]) => k === l.etapa)![1], l.motivoPerdida ?? '',
    ]))

  const paginas = doc.getNumberOfPages()
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.text(`Información confidencial de ${agencia} · Página ${i} de ${paginas}`, 14, 204)
  }
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  doc.save(`reporte-leads-${iso(r.desde)}-a-${iso(ultimoDia)}.pdf`)
}
