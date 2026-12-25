// Tâche quotidienne (planifiée avec pg_cron ou un cron externe, protégée par CRON_SECRET) :
//  1. crée la facture d'abonnement du mois pour chaque société active, impayée ou en fin d'essai ;
//  2. passe en « impayé » après le délai de grâce, puis suspend après N jours.
//  3. débite la carte enregistrée (Stripe) des sociétés qui ont choisi le paiement automatique.
// CMI n'a pas de prélèvement automatique : chaque facture est payée via un lien (page Abonnement).
import Stripe from 'npm:stripe@17'
import { markFailed, markPaid, platformCard } from '../_shared/accounts.ts'
import { admin, env, json } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== env('CRON_SECRET')) return json({ error: 'forbidden' }, 403)
  const db = admin()
  const today = new Date()
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const periodStart = iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)))
  const periodEnd = iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)))
  const { data: cfg } = await db.from('platform_settings').select('*').single()
  const { data: plans } = await db.from('plans').select('*')
  const { data: companies } = await db.from('companies').select('id, currency, plan_id, status, trial_ends_at, gateway, autopay')
  let created = 0

  for (const c of companies ?? []) {
    if (c.status === 'suspended') continue
    if (c.status === 'trial' && c.trial_ends_at && c.trial_ends_at > iso(today)) continue
    const plan = plans?.find((p) => p.id === c.plan_id)
    if (!plan) continue
    const amount = c.currency === 'MAD' ? plan.price_mad : c.currency === 'EUR' ? plan.price_eur : plan.price_usd
    const due = new Date(today); due.setDate(due.getDate() + 5)
    const { error } = await db.from('platform_invoices').insert({
      company_id: c.id, number: `TUFU-${periodStart.slice(0, 7)}-${c.id.slice(0, 6)}`, plan_id: plan.id,
      period_start: periodStart, period_end: periodEnd, amount, currency: c.currency, due_at: iso(due),
    })
    if (!error) created++
  }

  // Paiement automatique, à l'échéance : 3 essais au plus, espacés de 3 jours
  let charged = 0
  for (const c of (companies ?? []).filter((x) => x.autopay)) {
    try { charged += await autopay(db, c, iso(today)) } catch (e) { console.error('autopay', c.id, e) }
  }

  const grace = new Date(today); grace.setDate(grace.getDate() - (cfg?.grace_days ?? 7))
  const cut = new Date(today); cut.setDate(cut.getDate() - (cfg?.suspend_after_days ?? 30))
  const { data: unpaid } = await db.from('platform_invoices').select('company_id, due_at').in('status', ['open', 'failed'])
  for (const u of unpaid ?? []) {
    if (u.due_at < iso(cut)) await db.from('companies').update({ status: 'suspended' }).eq('id', u.company_id).neq('status', 'suspended')
    else if (u.due_at < iso(grace)) await db.from('companies').update({ status: 'past_due' }).eq('id', u.company_id).in('status', ['active', 'trial'])
  }
  await db.from('audit_log').insert({ actor_kind: 'system', action: 'billing_run', details: { created, charged } })
  return json({ ok: true, created, charged })
})

async function autopay(db: ReturnType<typeof admin>, c: { id: string; gateway: string }, today: string) {
  const { data: card } = await db.from('payment_methods').select('*').eq('company_id', c.id).eq('is_default', true).maybeSingle()
  const { data: customer } = await db.from('billing_customers').select('stripe_customer_id').eq('company_id', c.id).maybeSingle()
  if (!card || !customer) return 0
  const { data: due } = await db.from('platform_invoices').select('*').eq('company_id', c.id).in('status', ['open', 'failed']).lte('due_at', today).gt('amount', 0)
  let n = 0
  for (const i of due ?? []) {
    if (!(await platformCard(db, c.gateway, i.currency)).save) continue
    const { data: tries } = await db.from('payments').select('id, status, provider, provider_ref, created_at').eq('platform_invoice_id', i.id).order('created_at', { ascending: false })
    // Essai précédent sans réponse (coupure) : demander à Stripe ce qu'il est devenu, ne jamais débiter une deuxième fois à l'aveugle
    const lost = tries?.find((p) => p.status === 'pending' && p.provider === 'stripe' && !p.provider_ref)
    if (lost) {
      const list = await new Stripe(env('STRIPE_SECRET_KEY')).paymentIntents.list({ customer: customer.stripe_customer_id, limit: 100, created: { gte: Math.floor(Date.parse(lost.created_at) / 1000) - 60 } })
      const pi = list.data.find((x) => x.metadata.payment_id === lost.id)
      if (pi?.status === 'succeeded') { await markPaid(db, lost.id, pi.id, { id: pi.id }, { brand: card.brand, last4: card.last4 }); n++ }
      else await markFailed(db, lost.id, { id: pi?.id ?? null, code: pi?.status ?? 'not_sent' })
      continue
    }
    if (tries?.some((p) => p.status === 'pending' && (p.provider !== 'stripe' || Date.parse(p.created_at) > Date.now() - 864e5))) continue // paiement déjà en cours
    const auto = (tries ?? []).filter((p) => p.provider_ref?.startsWith('pi_') && p.status === 'failed')
    if (auto.length >= 3 || (auto[0] && Date.parse(auto[0].created_at) > Date.now() - 3 * 864e5)) continue
    const { data: pay } = await db.from('payments').insert({ company_id: c.id, purpose: 'subscription', platform_invoice_id: i.id, provider: 'stripe', amount: i.amount, currency: i.currency }).select().single()
    if (!pay) continue
    try {
      const pi = await new Stripe(env('STRIPE_SECRET_KEY')).paymentIntents.create({
        amount: Math.round(Number(i.amount) * 100), currency: i.currency.toLowerCase(), customer: customer.stripe_customer_id,
        payment_method: card.provider_id, off_session: true, confirm: true, description: `TUFU ${i.number}`, metadata: { payment_id: pay.id, account: 'platform' },
      }, { idempotencyKey: pay.id })
      if (pi.status !== 'succeeded') throw Object.assign(new Error(pi.status), { payment_intent: { id: pi.id } })
      await markPaid(db, pay.id, pi.id, { id: pi.id }, { brand: card.brand, last4: card.last4 })
      n++
    } catch (e) {
      const x = e as { type?: string; code?: string; payment_intent?: { id: string } }
      // Refus de la banque : la carte est signalée ; panne réseau : on ne sait pas si le débit a eu lieu, le paiement reste « en attente »
      if (!x.payment_intent) { console.error('autopay', i.number, e); continue }
      await db.from('payments').update({ provider_ref: x.payment_intent.id, card_brand: card.brand, card_last4: card.last4 }).eq('id', pay.id)
      await markFailed(db, pay.id, { id: x.payment_intent.id, code: x.code ?? null })
      await db.from('payment_methods').update({ status: 'failed' }).eq('id', card.id)
    }
  }
  return n
}
