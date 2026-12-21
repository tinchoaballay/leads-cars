import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import { numeroWhatsApp } from './dominio/telefono'
import { rutaTienda, validarSlug } from './dominio/tienda'

// Hoja del gerente: enlace público, WhatsApp y si se muestran los precios.
export default function ConfigTienda({ cerrar }: { cerrar: () => void }) {
  const db = supabase!
  const [cfg, setCfg] = useState<{ slug: string; whatsapp: string | null; mostrar_precios: boolean } | null>(null)
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    void db.from('agencias').select('slug,whatsapp,mostrar_precios').limit(1).single().then(({ data, error }) => {
      if (error) setAviso(error.message)
      else setCfg(data)
    })
  }, [db])

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const slug = String(d.get('slug')).trim().toLowerCase()
    const problema = validarSlug(slug)
    if (problema) return setAviso(problema)
    const texto = String(d.get('whatsapp')).trim()
    setOcupado(true)
    setAviso('')
    const { error } = await db.rpc('guardar_tienda', {
      p_slug: slug, p_whatsapp: texto ? numeroWhatsApp(texto) : '', p_mostrar_precios: d.get('precios') === 'on',
    })
    setOcupado(false)
    if (error) return setAviso(error.message)
    setCfg({ slug, whatsapp: texto ? numeroWhatsApp(texto) : null, mostrar_precios: d.get('precios') === 'on' })
    setAviso('Guardado.')
  }

  const enlace = cfg ? `${window.location.origin}${rutaTienda(cfg.slug)}` : ''
  async function copiar() {
    try { await navigator.clipboard.writeText(enlace); setCopiado(true) } catch { setAviso('No se pudo copiar. Seleccionalo y copialo a mano.') }
  }

  return (
    <div className="fondo">
      <div className="hoja" role="dialog" aria-modal="true" aria-label="Mi tienda web">
        <div className="fila">
          <h1>Mi tienda web</h1>
          <button className="btn sm" type="button" onClick={cerrar}>Cerrar</button>
        </div>
        {!cfg && !aviso && <p className="sub">Cargando…</p>}
        {cfg && (
          <>
            <p className="sub">Tus clientes ven las unidades que marques como "Publicar en la tienda web" y te consultan desde ahí: la consulta entra sola como lead de origen "Web propia".</p>
            <div className="notice">
              <b>{enlace}</b>
              <span className="acciones">
                <button type="button" className="btn sm" onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar enlace'}</button>
                <a className="btn sm" href={enlace} target="_blank" rel="noopener">Abrir tienda</a>
              </span>
            </div>
            <form className="f" onSubmit={guardar}>
              <label>Nombre del enlace<input name="slug" defaultValue={cfg.slug} autoComplete="off" /></label>
              <label>WhatsApp de la agencia<input name="whatsapp" type="tel" inputMode="tel" defaultValue={cfg.whatsapp ?? ''} placeholder="Con código de área, ej. 381 555-0100" /></label>
              <label className="chk"><input type="checkbox" name="precios" defaultChecked={cfg.mostrar_precios} /> Mostrar los precios en la tienda</label>
              <p className="sub">Si cambiás el nombre del enlace, los enlaces que ya compartiste dejan de funcionar.</p>
              {aviso && <div className="notice" role="status">{aviso}</div>}
              <button className="btn p big" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
            </form>
          </>
        )}
        {!cfg && aviso && <div className="notice" role="alert">{aviso}</div>}
      </div>
    </div>
  )
}
