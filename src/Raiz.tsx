import { lazy, Suspense, useEffect, useState } from 'react'
import { supabase } from './supabase'
import App from './App'

// Página de presentación (landing). Se carga aparte para no pesar en la app.
const Landing = lazy(() => import('./landing/Landing'))

// En la raíz del sitio: quien no tiene sesión ve la landing; quien ya la tiene entra directo a la app.
export default function Raiz() {
  const [conSesion, setConSesion] = useState<boolean | undefined>(undefined)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setConSesion(!!data.session))
  }, [])

  if (!supabase) return <App />
  if (conSesion === undefined) return <p className="centro sub">Cargando…</p>
  if (conSesion) return <App />
  return (
    <Suspense fallback={<p className="centro sub">Cargando…</p>}>
      <Landing />
    </Suspense>
  )
}
