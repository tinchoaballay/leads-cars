import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import Raiz from './Raiz.tsx'
import { leerRuta } from './dominio/tienda'

// La tienda pública (/tienda/...) no necesita login y se carga aparte.
const Tienda = lazy(() => import('./Tienda'))
const esTienda = leerRuta(window.location.pathname) !== null
// La raíz sin parámetros muestra la landing; /?registro, /?ingresar y /?invitacion van directo a la app.
const p = new URLSearchParams(window.location.search)
const esRaiz = window.location.pathname === '/' && !p.has('registro') && !p.has('ingresar') && !p.has('invitacion')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {esTienda ? <Suspense fallback={<p className="centro sub">Cargando…</p>}><Tienda /></Suspense> : esRaiz ? <Raiz /> : <App />}
  </StrictMode>,
)
