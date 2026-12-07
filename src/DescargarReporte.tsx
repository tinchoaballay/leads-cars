import { useState } from 'react'
import { PERIODOS, rango, type Periodo } from './dominio/reporte'

export default function DescargarReporte({ agencia }: { agencia: string }) {
  const [periodo, setPeriodo] = useState<(typeof PERIODOS)[number][0]>('mes')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function descargar() {
    let r
    if (periodo === 'fechas') {
      if (!desde || !hasta || desde > hasta) return setAviso('Elegí las dos fechas, en orden.')
      const fin = new Date(`${hasta}T00:00`)
      fin.setDate(fin.getDate() + 1)
      r = { desde: new Date(`${desde}T00:00`), hasta: fin }
    } else r = rango(periodo as Periodo)

    setOcupado(true)
    setAviso('')
    try {
      // El generador de PDF se descarga recién cuando hace falta.
      const { descargarReporte } = await import('./pdf')
      await descargarReporte(agencia, r)
    } catch (e) {
      setAviso(`No se pudo generar el reporte: ${(e as Error).message}`)
    }
    setOcupado(false)
  }

  return (
    <section className="box">
      <div className="titulo">Descargar reporte en PDF</div>
      <label>
        Período
        <select value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)}>
          {PERIODOS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
      </label>
      {periodo === 'fechas' && (
        <div className="grilla">
          <label>Desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
          <label>Hasta<input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
        </div>
      )}
      {aviso && <div className="notice" role="alert">{aviso}</div>}
      <button className="btn p" onClick={descargar} disabled={ocupado}>{ocupado ? 'Generando…' : 'Descargar PDF'}</button>
      <span className="sub">Incluye nombres y teléfonos de clientes.</span>
    </section>
  )
}
