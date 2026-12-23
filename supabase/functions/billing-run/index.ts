// Tâche quotidienne (planifiée avec pg_cron ou un cron externe, protégée par CRON_SECRET) :
//  1. crée la facture d'abonnement du mois pour chaque société active, impayée ou en fin d'essai ;
//  2. passe en « impayé » après le délai de grâce, puis suspend après N jours.
// CMI n'a pas de prélèvement automatique : chaque facture est payée via un lien (page Abonnement).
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
  const { data: companies } = await db.from('companies').select('id, currency, plan_id, status, trial_ends_at')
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

  const grace = new Date(today); grace.setDate(grace.getDate() - (cfg?.grace_days ?? 7))
  const cut = new Date(today); cut.setDate(cut.getDate() - (cfg?.suspend_after_days ?? 30))
  const { data: unpaid } = await db.from('platform_invoices').select('company_id, due_at').in('status', ['open', 'failed'])
  for (const u of unpaid ?? []) {
    if (u.due_at < iso(cut)) await db.from('companies').update({ status: 'suspended' }).eq('id', u.company_id).neq('status', 'suspended')
    else if (u.due_at < iso(grace)) await db.from('companies').update({ status: 'past_due' }).eq('id', u.company_id).in('status', ['active', 'trial'])
  }
  await db.from('audit_log').insert({ actor_kind: 'system', action: 'billing_run', details: { created } })
  return json({ ok: true, created })
})
