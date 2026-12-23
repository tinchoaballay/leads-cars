import { urlLogo } from './fotos'
import { enlaceFacebook, enlaceInstagram, urlComoLlegar, urlMapa, type AgenciaPublica } from './dominio/marca'
import { enlaceWhatsApp } from './dominio/tienda'
import { numeroWhatsApp } from './dominio/telefono'

// Piezas de la tienda que también se usan en la vista previa del gerente.

export function CabeceraTienda({ a, logoUrl, alInicio }: { a: AgenciaPublica; logoUrl?: string | null; alInicio: () => void }) {
  const logo = logoUrl !== undefined ? logoUrl : a.logo ? urlLogo(a.logo) : null
  return (
    <header className="t-barra">
      <button type="button" className="t-marca" onClick={alInicio}>
        {logo && <img className="t-logo" src={logo} alt="" />}
        <span>{a.nombre}</span>
      </button>
      {a.whatsapp && (
        <a className="t-btn" href={enlaceWhatsApp(a.whatsapp, `Hola, vi la tienda online de ${a.nombre}.`)} target="_blank" rel="noopener">WhatsApp</a>
      )}
    </header>
  )
}

export function MapaAgencia({ lat, lng }: { lat: number; lng: number }) {
  return (
    <div className="t-mapa">
      <iframe title="Ubicación de la agencia en el mapa" src={urlMapa(lat, lng)} loading="lazy" referrerPolicy="no-referrer" />
    </div>
  )
}

// "Dónde estamos": dirección, horarios, mapa, redes y opiniones. Solo se dibuja lo que la agencia cargó.
export function PieTienda({ a }: { a: AgenciaPublica }) {
  const direccion = [a.direccion, a.ciudad].filter(Boolean).join(', ')
  const comoLlegar = urlComoLlegar(a)
  const hayMapa = a.lat != null && a.lng != null
  const hayAlgo = direccion || a.horarios || a.instagram || a.facebook || a.google_url || hayMapa
  return (
    <footer className="t-pie">
      {hayAlgo && (
        <section className="t-contacto" aria-label="Dónde estamos">
          <div className="t-info">
            <h2>Dónde estamos</h2>
            {direccion && <p>{direccion}</p>}
            {a.horarios && <p className="t-horarios">{a.horarios}</p>}
            <div className="t-links">
              {comoLlegar && <a className="t-btn sec" href={comoLlegar} target="_blank" rel="noopener noreferrer">Cómo llegar</a>}
              {a.whatsapp && <a className="t-btn sec" href={`tel:+${numeroWhatsApp(a.whatsapp)}`}>Llamar</a>}
              {a.instagram && <a className="t-btn sec" href={enlaceInstagram(a.instagram)} target="_blank" rel="noopener noreferrer">Instagram</a>}
              {a.facebook && <a className="t-btn sec" href={enlaceFacebook(a.facebook)} target="_blank" rel="noopener noreferrer">Facebook</a>}
              {a.google_url && <a className="t-btn sec" href={a.google_url} target="_blank" rel="noopener noreferrer">Ver opiniones en Google</a>}
            </div>
          </div>
          {hayMapa && <MapaAgencia lat={a.lat!} lng={a.lng!} />}
        </section>
      )}
      <p className="t-firma">{a.nombre}</p>
    </footer>
  )
}
