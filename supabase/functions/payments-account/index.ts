// Le propriétaire enregistre ses identifiants marchands (CMI ou Stripe) pour encaisser ses factures.
// Les clés ne repartent jamais vers le navigateur : GET ne renvoie que l'état.
import { admin, caller, cors, json } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const { user } = await caller(req)
  if (!user) return json({ error: 'not signed in' }, 401)
  const db = admin()
  const { data: me } = await db.from('profiles').select('company_id, role, active').eq('id', user.id).single()
  if (!me || me.role !== 'owner' || !me.active) return json({ error: 'owner only' }, 403)

  if (req.method === 'POST') {
    const b = await req.json()
    if (!['cmi', 'stripe'].includes(b.provider)) return json({ error: 'invalid provider' }, 400)
    const row: Record<string, unknown> = { company_id: me.company_id, provider: b.provider, mode: b.mode === 'live' ? 'live' : 'test', enabled: !!b.enabled, updated_at: new Date().toISOString() }
    // Un champ laissé vide conserve la valeur déjà enregistrée
    for (const k of ['cmi_client_id', 'cmi_store_key', 'cmi_gateway_url', 'stripe_secret_key', 'stripe_webhook_secret']) if (b[k]) row[k] = String(b[k]).trim()
    const { error } = await db.from('payment_accounts').upsert(row)
    if (error) return json({ error: error.message }, 400)
    await db.from('audit_log').insert({ actor: user.id, actor_kind: 'admin', action: 'payment_account_saved', target: me.company_id, details: { provider: b.provider, mode: row.mode, enabled: row.enabled } })
  }
  const { data: a } = await db.from('payment_accounts').select('provider, mode, enabled, cmi_client_id, cmi_store_key, stripe_secret_key').eq('company_id', me.company_id).maybeSingle()
  return json(a ? { provider: a.provider, mode: a.mode, enabled: a.enabled, configured: !!((a.cmi_client_id && a.cmi_store_key) || a.stripe_secret_key) } : null)
})
