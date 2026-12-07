import { useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import { CONFIG_INICIAL, type ConfigScore, type Senal } from './dominio/tipos'
import { SENALES } from './textos'

type Parametro = Exclude<keyof ConfigScore, 'puntos'>
const PARAMETROS: [Parametro, string, number, number?][] = [
  ['dias_sin_contacto_antes_de_bajar', 'Días sin contacto antes de bajar', 0],
  ['puntos_que_baja_por_dia', 'Puntos que baja por día', 0],
  ['maximo_que_puede_bajar', 'Máximo que puede bajar', 0],
  ['umbral_tibio', 'Score mínimo para tibio', 1, 99],
  ['umbral_caliente', 'Score mínimo para caliente', 1, 100],
]

export default function PuntosScore({ config, guardado }: { config: ConfigScore & { agencia_id?: string }; guardado: () => void }) {
  const [valores, setValores] = useState<ConfigScore>(config)
  const [version, setVersion] = useState(0)
  const [aviso, setAviso] = useState('')

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const puntos = { ...valores.puntos }
    for (const s of Object.keys(SENALES) as Senal[]) if (s !== 'yacompro') puntos[s] = Number(d.get(s))
    const parametros = Object.fromEntries(PARAMETROS.map(([k]) => [k, Number(d.get(k))])) as Record<Parametro, number>
    if (parametros.umbral_tibio >= parametros.umbral_caliente) {
      return setAviso('El mínimo para tibio tiene que ser menor que el de caliente.')
    }
    const { data, error } = await supabase!.from('config_score')
      .update({ puntos, ...parametros }).eq('agencia_id', config.agencia_id!).select()
    if (error) return setAviso(error.message)
    if (!data.length) return setAviso('No se pudo guardar: solo el gerente puede cambiar los puntos.')
    setValores({ puntos, ...parametros })
    setAviso('Guardado. Los leads se recalcularon.')
    guardado()
  }

  const campo = (nombre: string, texto: string, valor: number, min?: number, max?: number) => (
    <label className="linea" key={nombre}>
      <span>{texto}</span>
      <input className="numero" name={nombre} type="number" step="1" min={min} max={max} defaultValue={valor} required />
    </label>
  )

  return (
    <>
      <div>
        <h1>Puntos del score</h1>
        <p className="sub">Si cambiás un valor, se recalculan todos los leads. Son valores iniciales para ajustar con datos reales.</p>
      </div>
      <form className="f" onSubmit={guardar} key={version}>
        <section className="box">
          <div className="titulo">Señales</div>
          {(Object.keys(SENALES) as Senal[]).filter((s) => s !== 'yacompro').map((s) => campo(s, SENALES[s], valores.puntos[s]))}
        </section>
        <section className="box">
          <div className="titulo">Inactividad y temperatura</div>
          {PARAMETROS.map(([k, texto, min, max]) => campo(k, texto, valores[k], min, max))}
        </section>
        {aviso && <div className="notice" role="status">{aviso}</div>}
        <button className="btn p">Guardar cambios</button>
        <button type="button" className="btn" onClick={() => {
          setValores(CONFIG_INICIAL)
          setVersion((v) => v + 1)
          setAviso('Valores iniciales cargados. Tocá "Guardar cambios" para aplicarlos.')
        }}>Volver a los valores iniciales</button>
      </form>
      <p className="sub">El score mide señales comerciales. No mide solvencia ni decide créditos.</p>
    </>
  )
}
