import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string
if (!url || !key) console.warn('TUFU: définissez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans web/.env')

export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing')
