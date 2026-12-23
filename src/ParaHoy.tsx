import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { todo } from './todo'
import NuevoLead from './NuevoLead'
import Registrar from './Registrar'
import Ficha from './Ficha'
import ListaLeads, { type LeadLista } from './ListaLeads'
import Resumen from './Resumen'
import PuntosScore from './ConfigScore'
import ImportarCSV from './ImportarCSV'
import Datos from './Datos'
import Stock from './Stock'
import Oportunidades from './Oportunidades'
import type { LeadResumen } from './dominio/resumen'
import { fechaHora, TEMPERATURA } from './textos'
import { numeroWhatsApp } from './dominio/telefono'
import { paraHoy, proximaTarea, type Motivo } from './dominio/paraHoy'
import { calcularScore, temperatura } from './dominio/score'
import {
  ETAPAS,
  type ConfigScore,
  type Credito,
  type Etapa,
  type Senal,
  type Temperatura,
} from './dominio/tipos'

type Fila = {
  id: string
  etapa: Etapa
  credito: Credito | null
  temperatura_manual: Temperatura | null
  ultima_interaccion: string
  marca: string | null
  modelo: string | null
  anio: number | null
  vendedor_id: string | null
  origen: string
  forma_pago: string | null
  motivo_perdida: string | null
  creado_en: string
  primer_contacto_en: string | null
  importado: boolean
  clientes: { nombre: string; telefono: string }
  tareas: {
    id: string
    tipo: string
    vence_en: string
    estado: 'pendiente' | 'completada' | 'cancelada'
  }[]
  eventos_score: { senal: Senal }[]
  lead_autos: { id: string; marca: string | null; modelo: string | null; anio: number | null }[]
}

type LeadPantalla = LeadLista & LeadResumen

const CREDITO: Partial<Record<Credito, string>> = {
  porevaluar: 'Crédito por evaluar',
  califica: 'Califica a crédito',
  financiera: 'Crédito: financiera',
  propio: 'Crédito: propio',
  no: 'No califica a crédito',
}

const hora = (d: Date) =>
  d.toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })

function hace(desde: Date) {
  const horas = Math.round((Date.now() - desde.getTime()) / 3600e3)
  if (horas < 1) return 'hace menos de 1 h'
  return horas < 48 ? `hace ${horas} h` : `hace ${Math.floor(horas / 24)} d`
}

const iniciales = (nombre: string) =>
  nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')

function Icono({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="ico">
      <path d={d} />
    </svg>
  )
}

const ICONO = {
  whatsapp: 'M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.7-5A8.5 8.5 0 1 1 21 11.5z',
  llamar:
    'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  registrar: 'M5 12.5l4.5 4.5L19 7.5',
}

function etiqueta(
  motivo: Motivo,
  lead: LeadPantalla
): string {
  const t = proximaTarea(lead)

  const deLaTarea = !t
    ? 'Sin próxima tarea'
    : t.vence_en < new Date()
      ? `Vencida: ${t.tipo} · ${fechaHora(t.vence_en)}`
      : t.vence_en.toDateString() === new Date().toDateString()
        ? `Hoy ${hora(t.vence_en)}: ${t.tipo}`
        : ''

  if (motivo === 'credito') {
    return (
      'Parece calificar a crédito y no tiene visita agendada' +
      (deLaTarea && ` · ${deLaTarea}`)
    )
  }

  if (motivo === 'caliente') {
    return `Caliente, sin contacto ${hace(lead.ultima_interaccion)}`
  }

  return deLaTarea
}

async function traer() {
  const db = supabase!

  // La base ya filtra: el vendedor recibe solo sus leads y el gerente, los de su agencia.
  const [filas, config, perfiles] = await Promise.all([
    todo<Fila>((desde, hasta) =>
      db
        .from('leads')
        .select(
          'id,etapa,credito,temperatura_manual,ultima_interaccion,marca,modelo,anio,vendedor_id,origen,forma_pago,motivo_perdida,creado_en,primer_contacto_en,importado,clientes(nombre,telefono),lead_autos(id,marca,modelo,anio),tareas(id,tipo,vence_en,estado),eventos_score(senal)'
        )
        .order('creado_en', { ascending: false })
        .order('id')
        .range(desde, hasta) as unknown as PromiseLike<{
        data: Fila[] | null
        error: { message: string } | null
      }>
    ),
    db.from('config_score').select('*').single(),
    db.from('perfiles').select('id,nombre'),
  ])

  const error = config.error ?? perfiles.error
  if (error) throw new Error(error.message)

  const nombres = new Map(
    perfiles.data!.map((p) => [p.id, p.nombre as string])
  )

  return {
    config: config.data as ConfigScore,
    leads: filas.map(
      (f): LeadPantalla => ({
        id: f.id,
        etapa: f.etapa,
        credito: f.credito,
        temperatura_manual: f.temperatura_manual,
        ultima_interaccion: new Date(f.ultima_interaccion),
        senales: f.eventos_score.map((e) => e.senal),
        tareas: f.tareas.map((t) => ({
          ...t,
          vence_en: new Date(t.vence_en),
        })),
        cliente: f.clientes.nombre,
        telefono: f.clientes.telefono.replace(/\D/g, ''),
        // En las tarjetas: el auto principal y cuántos otros le interesan ("Corolla +2").
        auto:
          ([f.marca, f.modelo, f.anio].filter(Boolean).join(' ') || 'Sin vehículo') +
          (f.lead_autos.length ? ` +${f.lead_autos.length}` : ''),
        autoPrincipal:
          [f.marca, f.modelo, f.anio].filter(Boolean).join(' ') || 'Sin vehículo',
        otrosAutos: f.lead_autos.map((a) => ({
          id: a.id,
          texto: [a.marca, a.modelo, a.anio].filter(Boolean).join(' ') || 'Sin datos',
        })),
        vendedorId: f.vendedor_id,
        creado_en: new Date(f.creado_en),
        primer_contacto_en: f.primer_contacto_en
          ? new Date(f.primer_contacto_en)
          : null,
        origen: f.origen,
        importado: f.importado,
        sinUrgencia: f.importado && !f.primer_contacto_en,
        formaPago: f.forma_pago,
        motivoPerdida: f.motivo_perdida,
        vendedor: f.vendedor_id
          ? (nombres.get(f.vendedor_id) ?? '—')
          : 'Sin asignar',
      })
    ),
  }
}

export default function ParaHoy({
  esGerente,
  agencia,
}: {
  esGerente: boolean
  agencia: string
}) {
  const [datos, setDatos] = useState<Awaited<ReturnType<typeof traer>> | null>(
    null
  )
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [vista, setVista] = useState<
    'hoy' | 'leads' | 'stock' | 'resumen' | 'score' | 'datos'
  >('hoy')
  const [ficha, setFicha] = useState<string | null>(null)
  const [registrando, setRegistrando] = useState<LeadPantalla | null>(null)
  const [importando, setImportando] = useState(false)
  // Oportunidades pendientes (las cuenta el componente Oportunidades) y aviso cuando entra una nueva.
  const [nOport, setNOport] = useState(0)
  const [hayNueva, setHayNueva] = useState(false)
  const nOportAntes = useRef<number | null>(null)

  const cargar = useCallback(() => {
    traer()
      .then((d) => {
        setDatos(d)
        setError('')
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  // Recarga al volver a la pestaña, para no mostrar datos viejos.
  useEffect(() => {
    cargar()
    window.addEventListener('focus', cargar)
    // Cada minuto, para enterarse de oportunidades nuevas sin tener que recargar.
    const cada = window.setInterval(cargar, 60_000)
    return () => { window.removeEventListener('focus', cargar); window.clearInterval(cada) }
  }, [cargar])

  const contarOportunidades = useCallback((n: number) => {
    if (nOportAntes.current !== null && n > nOportAntes.current) setHayNueva(true)
    nOportAntes.current = n
    setNOport(n)
  }, [])

  // El número también va en el título de la pestaña del navegador.
  useEffect(() => {
    document.title = nOport > 0 ? `(${nOport}) Leads Automotor` : 'Leads Automotor'
  }, [nOport])
  useEffect(() => { if (vista === 'hoy') setHayNueva(false) }, [vista])

  if (error) {
    return (
      <div className="notice" role="alert">
        No pudimos cargar los leads: {error}{' '}
        <button className="btn sm" onClick={cargar}>
          Reintentar
        </button>
      </div>
    )
  }

  if (!datos) return <p className="sub">Cargando…</p>

  const filas = paraHoy(datos.leads, datos.config)

  const paraDespues =
    datos.leads.filter(
      (l) => l.etapa !== 'ganado' && l.etapa !== 'perdido'
    ).length - filas.length

  return (
    <>
      <nav className="pestanas" aria-label="Secciones">
        {(
          [
            ['hoy', 'Para hoy'],
            ['leads', 'Leads'],
            ['stock', 'Stock'],
            ['resumen', 'Resumen'],
            ['score', 'Score'],
            ['datos', 'Datos'],
          ] as const
        )
          .filter(([v]) => (v !== 'score' && v !== 'datos') || esGerente)
          .map(([v, n]) => (
            <button
              key={v}
              type="button"
              aria-current={vista === v ? 'page' : undefined}
              onClick={() => {
                setMensaje('')
                setVista(v)
              }}
            >
              {n}
              {v === 'hoy' && nOport > 0 && (
                <span className="insignia" aria-label={`${nOport} ${nOport === 1 ? 'oportunidad' : 'oportunidades'}`}>{nOport}</span>
              )}
            </button>
          ))}
      </nav>

      {hayNueva && vista !== 'hoy' && (
        <div className="alerta-oportunidad" role="alert">
          <span><b>¡Nueva oportunidad!</b> Entró una unidad que le encaja a un cliente.</span>
          <button type="button" className="btn sm" onClick={() => { setVista('hoy'); setHayNueva(false) }}>Verla</button>
        </div>
      )}

      {mensaje && (
        <div className="notice" role="status">
          {mensaje}
        </div>
      )}

      <Oportunidades
        mostrar={vista === 'hoy'}
        leads={datos.leads}
        abrir={(id) => { setMensaje(''); setFicha(id) }}
        cuenta={contarOportunidades}
      />

      {vista === 'resumen' ? (
        <Resumen
          agencia={agencia}
          leads={datos.leads}
          config={datos.config}
          esGerente={esGerente}
        />
      ) : vista === 'stock' ? (
        <Stock esGerente={esGerente} />
      ) : vista === 'datos' ? (
        <Datos cambio={(m) => { setMensaje(m); setVista('hoy'); cargar() }} />
      ) : vista === 'score' ? (
        <PuntosScore config={datos.config} guardado={cargar} />
      ) : vista === 'leads' ? (
        <ListaLeads
          leads={datos.leads}
          config={datos.config}
          esGerente={esGerente}
          abrir={(id) => {
            setMensaje('')
            setFicha(id)
          }}
          importarCSV={() => setImportando(true)}
        />
      ) : (
        <>
          <div>
            <h1>Para hoy{nOport > 0 && <span className="insignia grande">{nOport}</span>}</h1>
            <p className="sub">
              {filas.length
                ? `${filas.length} lead${filas.length > 1 ? 's' : ''} para atender, el más urgente primero`
                : 'Estás al día'}
            </p>
          </div>

          {!filas.length && (
            <div className="box">
              <p className="sub">No tenés nada pendiente por ahora.</p>
            </div>
          )}

          {filas.map(({ lead, motivo }) => {
            const temp = temperatura(lead, datos.config)
            const texto = etiqueta(motivo, lead)

            return (
              <article className={`tarjeta m-${motivo}`} key={lead.id}>
                <button
                  type="button"
                  className="tarjeta-cuerpo"
                  onClick={() => {
                    setMensaje('')
                    setFicha(lead.id)
                  }}
                >
                  <span className="tarjeta-cab">
                    <span className={`avatar ${temp}`} aria-hidden="true">
                      {iniciales(lead.cliente)}
                    </span>
                    <span className="tarjeta-nombre">
                      <b>{lead.cliente}</b>
                      <span className="sub">
                        {TEMPERATURA[temp]} {calcularScore(lead, datos.config).score}{' '}
                        · último contacto {hace(lead.ultima_interaccion)}
                        {esGerente && ` · ${lead.vendedor}`}
                      </span>
                    </span>
                  </span>

                  <span className="motivo">{texto}</span>

                  <span className="vehiculo">
                    <b>{lead.auto}</b>
                    <span className="sub">
                      {[
                        ETAPAS.find(([k]) => k === lead.etapa)![1],
                        lead.credito && CREDITO[lead.credito],
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </button>

                <div className="tarjeta-acc">
                  <a
                    className="btn"
                    href={`https://wa.me/${numeroWhatsApp(lead.telefono)}`}
                    target="_blank"
                    rel="noopener"
                  >
                    <Icono d={ICONO.whatsapp} />
                    WhatsApp
                  </a>

                  <a className="btn" href={`tel:${lead.telefono}`}>
                    <Icono d={ICONO.llamar} />
                    Llamar
                  </a>

                  <button
                    className="btn p"
                    onClick={() => {
                      setMensaje('')
                      setRegistrando(lead)
                    }}
                  >
                    <Icono d={ICONO.registrar} />
                    Registrar
                  </button>
                </div>
              </article>
            )
          })}

          {paraDespues > 0 && (
            <p className="sub">
              {paraDespues} lead{paraDespues > 1 ? 's' : ''} más con tarea para
              otro día. Los ves en la pestaña Leads.
            </p>
          )}
        </>
      )}

      {ficha && (
        <Ficha
          id={ficha}
          cerrar={() => {
            setFicha(null)
            cargar()
          }}
        />
      )}

      <button
        className="btn p flotante"
        onClick={() => {
          setMensaje('')
          setCargando(true)
        }}
      >
        + Nuevo lead
      </button>

      {registrando && (
        <Registrar
          lead={registrando}
          config={datos.config}
          otrosAutos={registrando.otrosAutos}
          cerrar={() => setRegistrando(null)}
          guardado={(m) => {
            setRegistrando(null)
            setMensaje(m)
            cargar()
          }}
        />
      )}

      {cargando && (
        <NuevoLead
          esGerente={esGerente}
          config={datos.config}
          cerrar={() => setCargando(false)}
          guardado={(m) => {
            setCargando(false)
            setMensaje(m)
            cargar()
          }}
        />
      )}

      {importando && (
        <ImportarCSV
          esGerente={esGerente}
          cerrar={() => setImportando(false)}
          guardado={(m) => {
            setImportando(false)
            setMensaje(m)
            cargar()
          }}
        />
      )}
    </>
  )
}