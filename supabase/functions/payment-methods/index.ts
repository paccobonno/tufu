// Moyens de paiement de l'abonnement TUFU (propriétaire de la société).
//  GET : ce qui est possible aujourd'hui → { card, save, provider }
//  POST { action: 'add' } : page Stripe où saisir la carte (rien n'est débité) → { url }
//  POST { action: 'default' | 'remove', id } : carte principale, ou retrait de la carte chez Stripe et ici.
// Le numéro de carte n'est jamais vu par TUFU. CMI n'enregistre pas de carte : elle est saisie à chaque paiement.
import Stripe from 'npm:stripe@17'
import { admin, caller, cors, env, json } from '../_shared/http.ts'
import { platformCard } from '../_shared/accounts.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { user } = await caller(req)
    if (!user) return json({ error: 'not signed in' }, 401)
    const db = admin()
    const { data: me } = await db.from('profiles').select('company_id, role, active, email').eq('id', user.id).single()
    if (!me || me.role !== 'owner' || !me.active) return json({ error: 'owner only' }, 403)
    const { data: co } = await db.from('companies').select('name, gateway, currency').eq('id', me.company_id).single()
    const st = await platformCard(db, co?.gateway, co?.currency ?? 'MAD')
    if (req.method !== 'POST') return json(st)

    const b = await req.json()
    if (b.action === 'add') {
      if (!st.save) return json({ error: 'card_unavailable' }, 400)
      const stripe = new Stripe(env('STRIPE_SECRET_KEY'))
      const { data: known } = await db.from('billing_customers').select('stripe_customer_id').eq('company_id', me.company_id).maybeSingle()
      let customer = known?.stripe_customer_id
      if (!customer) {
        const c = await stripe.customers.create({ name: co?.name, email: me.email ?? user.email ?? undefined, metadata: { company_id: me.company_id } })
        const { error } = await db.from('billing_customers').insert({ company_id: me.company_id, stripe_customer_id: c.id })
        if (error) return json({ error: error.message }, 400)
        customer = c.id
      }
      const back = `${env('APP_URL', 'http://localhost:5173')}/subscription?tab=pay`
      const lang = String(b.lang ?? 'fr')
      const s = await stripe.checkout.sessions.create({
        mode: 'setup', customer, payment_method_types: ['card'], success_url: `${back}&card=ok`, cancel_url: back,
        metadata: { kind: 'card_setup', company_id: me.company_id },
        locale: (['fr', 'en', 'es'].includes(lang) ? lang : 'auto') as Stripe.Checkout.SessionCreateParams.Locale,
      })
      return json({ url: s.url })
    }

    // La carte doit appartenir à la société de l'appelant
    const { data: card } = await db.from('payment_methods').select('*').eq('id', String(b.id ?? '')).eq('company_id', me.company_id).maybeSingle()
    if (!card) return json({ error: 'request_not_found' }, 404)
    if (b.action === 'default') {
      await db.from('payment_methods').update({ is_default: false }).eq('company_id', me.company_id).eq('is_default', true)
      const { error } = await db.from('payment_methods').update({ is_default: true }).eq('id', card.id)
      return error ? json({ error: error.message }, 400) : json({ ok: true })
    }
    if (b.action === 'remove') {
      if (env('STRIPE_SECRET_KEY')) {
        try { await new Stripe(env('STRIPE_SECRET_KEY')).paymentMethods.detach(card.provider_id) }
        catch (e) { if ((e as { code?: string }).code !== 'resource_missing' && !/not attached/i.test(String(e))) throw e }
      }
      await db.from('payment_methods').delete().eq('id', card.id)
      const { data: rest } = await db.from('payment_methods').select('id').eq('company_id', me.company_id).order('created_at', { ascending: false }).limit(1)
      if (!rest?.length) await db.from('companies').update({ autopay: false }).eq('id', me.company_id)
      else if (card.is_default) await db.from('payment_methods').update({ is_default: true }).eq('id', rest[0].id)
      return json({ ok: true })
    }
    return json({ error: 'invalid_input' }, 400)
  } catch (e) {
    console.error(e)
    return json({ error: 'server_error' }, 500)
  }
})
