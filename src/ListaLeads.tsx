
import { useState } from 'react'
import { proximaTarea } from './dominio/paraHoy'
import { calcularScore, estaAbierto, temperatura } from './dominio/score'
import { ETAPAS, type ConfigScore, type Credito, type Lead } from './dominio/tipos'
import { fechaHora, TEMPERATURA } from './textos'

export type LeadLista = Lead & {
  id: string
  cliente: string
  telefono: string
  auto: string
  autoPrincipal: string
  otrosAutos: { id: string; texto: string }[]
  vendedor: string
  vendedorId: string | null
  origen: string
  formaPago: string | null
  motivoPerdida: string | null
}

const sinAcentos = (t: string) =>
  t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

const SIN_FILTROS = {
  q: '',
  pago: '',
  credito: '',
  origen: '',
  vendedor: '',
  etapa: '',
  temp: '',
}

export default function ListaLeads({
  leads,
  config,
  esGerente,
  abrir,
  importarCSV,
}: {
  leads: LeadLista[]
  config: ConfigScore
  esGerente: boolean
  abrir: (id: string) => void
  importarCSV: () => void
}) {
  // En computadora arranca en tablero; en el celular, en lista.
  const [modo, setModo] = useState(() =>
    window.innerWidth < 700 ? 'lista' : 'tablero'
  )
  const [f, setF] = useState(SIN_FILTROS)

  const poner = (k: keyof typeof SIN_FILTROS, v: string) =>
    setF((x) => ({ ...x, [k]: v }))

  const q = sinAcentos(f.q.trim())
  const digitos = q.replace(/\D/g, '')

  const visibles = leads
    .filter((l) =>
      (!q ||
        sinAcentos(`${l.cliente} ${l.autoPrincipal} ${l.otrosAutos.map((a) => a.texto).join(' ')}`).includes(q) ||
        (digitos.length > 2 && l.telefono.includes(digitos))) &&
      (!f.pago || l.formaPago === f.pago) &&
      (!f.credito || l.credito === (f.credito as Credito)) &&
      (!f.origen || l.origen === f.origen) &&
      (!f.vendedor || l.vendedorId === f.vendedor) &&
      (!f.etapa || l.etapa === f.etapa) &&
      (!f.temp || temperatura(l, config) === f.temp)
    )
    // Primero los abiertos, de mayor a menor score.
    .sort(
      (a, b) =>
        Number(estaAbierto(b.etapa)) - Number(estaAbierto(a.etapa)) ||
        calcularScore(b, config).score - calcularScore(a, config).score
    )

  const vendedores = [
    ...new Map(
      leads
        .filter((l) => l.vendedorId)
        .map((l) => [l.vendedorId!, l.vendedor])
    ),
  ]

  const origenes = [...new Set(leads.map((l) => l.origen))].sort()
  const hayFiltros = Object.values(f).some(Boolean)

  const chips = (
    k: 'pago' | 'credito',
    opciones: [string, string][]
  ) => (
    <div className="chips">
      {opciones.map(([v, n]) => (
        <button
          key={v}
          type="button"
          className="chip"
          aria-pressed={f[k] === v}
          onClick={() => poner(k, v)}
        >
          {n}
        </button>
      ))}
    </div>
  )

  const select = (
    k: keyof typeof SIN_FILTROS,
    nombre: string,
    opciones: readonly (readonly [string, string])[]
  ) => (
    <label>
      {nombre}
      <select value={f[k]} onChange={(e) => poner(k, e.target.value)}>
        <option value="">Todos</option>
        {opciones.map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </label>
  )

  const tarjeta = (l: LeadLista, conEtapa: boolean) => {
    const temp = temperatura(l, config)
    const tarea = proximaTarea(l)
    const abierto = estaAbierto(l.etapa)
    const etapa = ETAPAS.find(([k]) => k === l.etapa)![1]

    return (
      <button
        type="button"
        key={l.id}
        className="box datos"
        onClick={() => abrir(l.id)}
      >
        <span>
          <b>{l.cliente}</b>{' '}
          <span className={`pill t-${temp}`}>
            {TEMPERATURA[temp]} {calcularScore(l, config).score}
          </span>
        </span>

        <span className="sub">
          {[l.auto, conEtapa && etapa, esGerente && l.vendedor]
            .filter(Boolean)
            .join(' · ')}
        </span>

        <span
          className={
            abierto && (tarea ? tarea.vence_en < new Date() : !l.sinUrgencia)
              ? 'tag late'
              : 'tag'
          }
        >
          {abierto
            ? tarea
              ? `${tarea.tipo} · ${fechaHora(tarea.vence_en)}`
              : l.sinUrgencia ? 'Base anterior' : 'Sin próxima tarea'
            : (l.motivoPerdida ?? 'Cerrado')}
        </span>
      </button>
    )
  }

  return (
    <>
      <div className="fila">
        <h1>Leads</h1>

        <div className="acciones">
          <button
            type="button"
            className="btn sm"
            onClick={importarCSV}
          >
            <span aria-hidden="true">↑</span> Importar CSV
          </button>

          <div className="chips">
            {[['lista', 'Lista'], ['tablero', 'Tablero']].map(([v, n]) => (
              <button
                key={v}
                type="button"
                className="chip"
                aria-pressed={modo === v}
                onClick={() => setModo(v)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      <input
        type="search"
        placeholder="Buscar por nombre, teléfono o vehículo"
        aria-label="Buscar leads"
        value={f.q}
        onChange={(e) => poner('q', e.target.value)}
      />

      <details>
        <summary>Filtros</summary>

        <div className="f">
          <div className="titulo">Pago</div>
          {chips('pago', [
            ['', 'Todos'],
            ['Contado', 'Contado'],
            ['Financiado', 'Financiado'],
            ['Mixto', 'Mixto'],
          ])}

          <div className="titulo">Crédito</div>
          {chips('credito', [
            ['', 'Todos'],
            ['porevaluar', 'Por evaluar'],
            ['califica', 'Califica'],
            ['financiera', 'Financiera'],
            ['propio', 'Propio'],
            ['no', 'No califica'],
          ])}

          {select('etapa', 'Etapa', ETAPAS)}
          {select('temp', 'Temperatura', Object.entries(TEMPERATURA))}
          {select(
            'origen',
            'Origen',
            origenes.map((o) => [o, o] as const)
          )}

          {esGerente && select('vendedor', 'Vendedor', vendedores)}
        </div>
      </details>

      {hayFiltros && (
        <div className="fila">
          <span className="sub">
            {visibles.length} de {leads.length} leads
          </span>

          <button
            className="btn sm"
            onClick={() => setF(SIN_FILTROS)}
          >
            Quitar filtros
          </button>
        </div>
      )}

      {!visibles.length ? (
        <div className="box">
          <p className="sub">
            {leads.length
              ? 'No hay leads con ese filtro.'
              : 'Todavía no cargaste leads.'}
          </p>
        </div>
      ) : modo === 'lista' ? (
        visibles.map((l) => tarjeta(l, true))
      ) : (
        <div className="tablero">
          {ETAPAS.map(([etapa, nombre]) => {
            const enEtapa = visibles.filter((l) => l.etapa === etapa)

            return (
              <section className="columna" key={etapa}>
                <div className="fila titulo">
                  <span>{nombre}</span>
                  <span>{enEtapa.length}</span>
                </div>

                {enEtapa.length
                  ? enEtapa.map((l) => tarjeta(l, false))
                  : <span className="sub">—</span>}
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}
