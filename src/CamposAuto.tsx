import { useState } from 'react'
import SelectorUnidad from './SelectorUnidad'
import { autoDeUnidad, MARCAS, MARCAS_MOTO, type AutoLead } from './dominio/unidades'

// Autos y motos: la lista sugiere las marcas de los dos tipos.
const TODAS_LAS_MARCAS = [...new Set([...MARCAS, ...MARCAS_MOTO])].sort((a, b) => a.localeCompare(b))

// Marca / modelo / año, o una unidad del stock. Si se edita el texto a mano, se desvincula la unidad.
export default function CamposAuto({ valor, cambiar, etiqueta = '' }: { valor: AutoLead; cambiar: (a: AutoLead) => void; etiqueta?: string }) {
  const [eligiendo, setEligiendo] = useState(false)
  const escribir = (c: Partial<AutoLead>) => cambiar({ ...valor, ...c, unidad_id: null, unidad_texto: '' })
  return (
    <div className="f">
      {valor.unidad_id ? (
        <div className="linea">
          <span><b>{valor.unidad_texto || `${valor.marca} ${valor.modelo} ${valor.anio}`}</b> <span className="sub">del stock</span></span>
          <button type="button" className="btn sm" aria-label="Desvincular del stock" onClick={() => cambiar({ ...valor, unidad_id: null, unidad_texto: '' })}>✕</button>
        </div>
      ) : (
        <div className="auto">
          <input list="marcas-auto" placeholder="Marca" aria-label={`Marca${etiqueta}`} value={valor.marca} onChange={(e) => escribir({ marca: e.target.value })} />
          <input placeholder="Modelo" aria-label={`Modelo${etiqueta}`} value={valor.modelo} onChange={(e) => escribir({ modelo: e.target.value })} />
          <input type="number" min={1980} max={2035} placeholder="Año" aria-label={`Año${etiqueta}`} value={valor.anio} onChange={(e) => escribir({ anio: e.target.value })} />
        </div>
      )}
      <datalist id="marcas-auto">{TODAS_LAS_MARCAS.map((m) => <option key={m} value={m} />)}</datalist>
      {!valor.unidad_id && <button type="button" className="link" onClick={() => setEligiendo(true)}>Elegir del stock</button>}
      {eligiendo && <SelectorUnidad cerrar={() => setEligiendo(false)} elegir={(u) => { cambiar(autoDeUnidad(u)); setEligiendo(false) }} />}
    </div>
  )
}
