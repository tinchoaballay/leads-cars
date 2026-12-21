import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { leerRuta } from './dominio/tienda'

// La tienda pública (/tienda/...) no necesita login y se carga aparte.
const Tienda = lazy(() => import('./Tienda'))
const esTienda = leerRuta(window.location.pathname) !== null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {esTienda ? <Suspense fallback={<p className="centro sub">Cargando…</p>}><Tienda /></Suspense> : <App />}
  </StrictMode>,
)
