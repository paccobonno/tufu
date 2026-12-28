const url = import.meta.env.VITE_SUPABASE_URL as string, key = import.meta.env.VITE_SUPABASE_ANON_KEY as string

/** Appel d'une fonction publique de la base, sans charger toute la bibliothèque Supabase sur la page d'accueil. */
export async function anonRpc<T = void>(name: 'public_plans' | 'public_legal' | 'request_demo', body: object = {}): Promise<T | null> {
  if (import.meta.env.MODE === 'demo') {
    if (name === 'request_demo') return null
    if (name === 'public_legal') return { name: 'Société Exemple', form: 'SARL', address: '1 rue Exemple, Casablanca', email: 'contact@exemple.ma', rc: '000000', ice: '000000000000000' } as T
    return [['small', 'Petite flotte', 249, 3, 2], ['starter', 'Starter', 709, 5, 3], ['pro', 'Pro', 1490, 25, 15], ['enterprise', 'Entreprise', 4900, null, null]].map(([id, n, price_mad, vehicle_limit, user_limit]) => ({ id, name: n, price_mad, vehicle_limit, user_limit, features: ['live', 'fleet', 'fuel', 'billing', ...(id === 'small' || id === 'starter' ? [] : ['market', 'optim'])] })) as T
  }
  const r = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? `HTTP ${r.status}`)
  const s = await r.text()
  return s ? (JSON.parse(s) as T) : null
}
