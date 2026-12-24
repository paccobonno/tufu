import { createClient } from '@supabase/supabase-js'
import { demoClient } from '@demo'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string
if (!url || !key) console.warn('TUFU: définissez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans web/.env')

// Arrivée par un lien d'invitation ou de réinitialisation : on demandera de choisir un mot de passe
if (typeof window !== 'undefined' && /type=(invite|recovery)/.test(window.location.hash)) sessionStorage.setItem('tufu-setpw', '1')

const real = createClient(url ?? 'http://localhost', key ?? 'missing')
// `vite build --mode demo` : données fictives pour vérifier l'affichage (absent du build de production).
export const supabase = (demoClient ?? real) as unknown as typeof real
