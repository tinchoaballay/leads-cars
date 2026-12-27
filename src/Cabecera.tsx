import { useEffect, useRef, useState } from 'react'
import Logo from './landing/Logo'

type Props = {
  nombre: string
  agencia: string
  rol: 'vendedor' | 'gerente'
  esAdmin: boolean
  verEquipo: () => void
  verAdmin: () => void
  salir: () => void
}

function iniciales(nombre: string) {
  const p = nombre.trim().split(/\s+/).filter(Boolean)
  if (!p.length) return '?'
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
}

// Cabecera de la app: logo de GENTORK, agencia y menú de la cuenta (equipo, superadmin, salir).
export default function Cabecera({ nombre, agencia, rol, esAdmin, verEquipo, verAdmin, salir }: Props) {
  const [abierto, setAbierto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false)
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false)
    }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('touchstart', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('mousedown', fuera)
      document.removeEventListener('touchstart', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [abierto])

  const ir = (accion: () => void) => () => {
    setAbierto(false)
    accion()
  }

  return (
    <header className="cab">
      <div className="cab-in">
        <span className="cab-logo"><Logo alto={20} /></span>
        <div className="cab-der">
          <div className="cab-quien">
            <b>{agencia}</b>
            <span>{nombre}</span>
          </div>
          <div className="cab-menu" ref={ref}>
            <button
              type="button"
              className="cab-avatar"
              aria-label="Menú de la cuenta"
              aria-haspopup="menu"
              aria-expanded={abierto}
              onClick={() => setAbierto(!abierto)}
            >
              {iniciales(nombre)}
            </button>
            {abierto && (
              <div className="cab-panel" role="menu">
                <div className="cab-ident">
                  <b>{nombre}</b>
                  <span>{agencia} · {rol === 'gerente' ? 'Gerente' : 'Vendedor'}</span>
                </div>
                {rol === 'gerente' && <button type="button" role="menuitem" onClick={ir(verEquipo)}>Mi equipo</button>}
                {esAdmin && <button type="button" role="menuitem" onClick={ir(verAdmin)}>Panel de superadmin</button>}
                <button type="button" role="menuitem" className="salir" onClick={ir(salir)}>Salir</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
