import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY

// null si faltan las variables: la app muestra un aviso en vez de quedar en blanco.
export const supabase = url && key ? createClient(url, key) : null
