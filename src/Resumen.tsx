import { numeros, type LeadResumen } from './dominio/resumen'
import { estaAbierto } from './dominio/score'
import { ETAPAS, type ConfigScore } from './dominio/tipos'
import type { LeadLista } from './ListaLeads'
import DescargarReporte from './DescargarReporte'

function Barras({ titulo, filas }: { titulo: string; filas: [string, number][] }) {
  const maximo = Math.max(1, ...filas.map(([, v]) => v))
  return (
    <section className="box">
      <div className="titulo">{titulo}</div>
      {filas.length ? filas.map(([nombre, v]) => (
        <div className="barra-dato" key={nombre}>
          <span>{nombre}</span>
          <span><i style={{ width: `${(v / maximo) * 100}%` }} /></span>
          <b>{v}</b>
        </div>
      )) : <span className="sub">Sin datos.</span>}
    </section>
  )
}

export default function Resumen({ leads, config, esGerente, agencia }: {
  agencia: string
  leads: (LeadLista & LeadResumen)[]
  config: ConfigScore
  esGerente: boolean
}) {
  const n = numeros(leads, config)
  const respuesta = n.minutosRespuesta === null ? '—'
    : n.minutosRespuesta < 90 ? `${n.minutosRespuesta} min` : `${(n.minutosRespuesta / 60).toFixed(1)} h`
  const abiertos = leads.filter((l) => estaAbierto(l.etapa))
  const origenes = [...new Set(leads.map((l) => l.origen))]
  const vendedores = [...new Map(leads.map((l) => [l.vendedorId, l.vendedor]))]

  const tarjetas: [string | number, string, boolean?][] = [
    [n.abiertos, 'Leads abiertos'],
    [n.calientes, 'Calientes'],
    [n.ganados, 'Ventas concretadas'],
    [`${n.conversion}%`, 'Conversión a ganado'],
    [n.vencidas, 'Tareas vencidas', n.vencidas > 0],
    [n.sinTarea, 'Abiertos sin tarea', n.sinTarea > 0],
    [respuesta, 'Primera respuesta (prom.)'],
  ]

  return (
    <>
      <div>
        <h1>Resumen</h1>
        <p className="sub">{esGerente ? 'Equipo completo' : 'Tus números'}</p>
      </div>
      {esGerente && <DescargarReporte agencia={agencia} />}
      <div className="kpis">
        {tarjetas.map(([valor, nombre, alerta]) => (
          <div className="kpi" key={nombre}><b className={alerta ? 'alerta' : ''}>{valor}</b><span className="sub">{nombre}</span></div>
        ))}
      </div>
      <Barras titulo="Leads por etapa" filas={ETAPAS.map(([k, nombre]) => [nombre, leads.filter((l) => l.etapa === k).length])} />
      <Barras titulo="Leads por origen" filas={origenes.map((o) => [o, leads.filter((l) => l.origen === o).length])} />
      <Barras
        titulo="Demanda de crédito (leads abiertos)"
        filas={([['Califica (sin precisar)', 'califica'], ['Financiera', 'financiera'], ['Crédito propio', 'propio'], ['Por evaluar', 'porevaluar'], ['No califica', 'no'], ['No necesita', 'noneeds'], ['Sin clasificar', null]] as const)
          .map(([nombre, k]) => [nombre, abiertos.filter((l) => l.credito === k).length])}
      />
      {esGerente && (
        <section className="box tabla">
          <div className="titulo">Por vendedor</div>
          <table>
            <thead><tr><th>Vendedor</th><th>Abiertos</th><th>Calientes</th><th>Vencidas</th><th>Sin tarea</th><th>Ganados</th></tr></thead>
            <tbody>
              {vendedores.map(([id, nombre]) => {
                const v = numeros(leads.filter((l) => l.vendedorId === id), config)
                return <tr key={id ?? 'sin'}><td><b>{nombre}</b></td><td>{v.abiertos}</td><td>{v.calientes}</td><td>{v.vencidas}</td><td>{v.sinTarea}</td><td>{v.ganados}</td></tr>
              })}
            </tbody>
          </table>
        </section>
      )}
    </>
  )
}
