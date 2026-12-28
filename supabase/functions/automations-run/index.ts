// Moteur d'automatisations, appelé toutes les 5 minutes par un cron (en-tête x-cron-secret) :
//   1. traite la file « outbox » : bienvenue, paiement reçu, paiement échoué, emails planifiés ;
//   2. une fois par jour (?daily=1) : fins d'essai, propriétaires inactifs, relances de factures clients.
// Appelé par un membre du bureau avec { invoice_id } : envoie tout de suite la relance de cette facture.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { admin, caller, cors, env, json } from '../_shared/http.ts'
import { render, sendEmail, sendWhatsApp } from '../_shared/messaging.ts'

type DB = SupabaseClient
const app = () => env('APP_URL', 'http://localhost:5173')
const iso = (d: Date) => d.toISOString().slice(0, 10)
const money = (n: number, cur: string) => `${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 2 }).format(n)} ${cur === 'MAD' ? 'DH' : cur}`

async function owner(db: DB, companyId: string) {
  const { data } = await db.from('profiles').select('id, full_name, email, locale').eq('company_id', companyId).eq('role', 'owner').eq('active', true).limit(1).maybeSingle()
  if (data && !data.email) {
    const { data: u } = await db.auth.admin.getUserById(data.id)
    data.email = u.user?.email ?? null
  }
  return data
}

async function enabled(db: DB, key: string) {
  const { data } = await db.from('automation_workflows').select('enabled, steps').eq('key', key).single()
  return data?.enabled ? (data.steps as number[]) : null
}

/** Envoie l'email d'une étape d'automatisation au propriétaire de la société. */
async function lifecycleEmail(db: DB, workflow: string, companyId: string, vars: Record<string, string> = {}) {
  const o = await owner(db, companyId)
  if (!o?.email) return 'no owner email'
  const { data: co } = await db.from('companies').select('name, plan_id, trial_ends_at, currency, plans(name, price_mad, price_eur, price_usd)').eq('id', companyId).single()
  const lang = ['fr', 'ar', 'en', 'es'].includes(o.locale) ? o.locale : 'fr'
  const { data: tpl } = await db.from('email_templates').select('subject, body').eq('workflow', workflow).eq('lang', lang).single()
  if (!tpl) return 'no template'
  const pl = co?.plans as unknown as { name: string; price_mad: number; price_eur: number; price_usd: number } | null
  const cur = co?.currency ?? 'MAD'
  const price = pl ? money(Number(cur === 'MAD' ? pl.price_mad : cur === 'EUR' ? pl.price_eur : pl.price_usd), cur) : ''
  const v = { company: co?.name ?? '', name: o.full_name?.split(' ')[0] ?? '', plan: pl?.name ?? '', amount: price, date: co?.trial_ends_at ?? '', link: `${app()}/subscription`, ...vars }
  const res = await sendEmail(o.email, render(tpl.subject, v), render(tpl.body, v))
  await db.from('message_log').insert({ company_id: companyId, workflow, channel: 'email', to_address: o.email, status: res.ok ? 'sent' : 'failed', provider_id: res.id, error: res.error })
  return res.ok ? 'ok' : res.error
}

async function processOutbox(db: DB) {
  const { data: jobs } = await db.from('outbox').select('*').eq('status', 'pending').lte('run_at', new Date().toISOString()).order('run_at').limit(50)
  for (const j of jobs ?? []) {
    let err: string | null = null
    try {
      if (j.kind === 'welcome') {
        const steps = await enabled(db, 'welcome')
        if (steps) for (const d of steps) {
          const at = new Date(); at.setDate(at.getDate() + d)
          await db.from('outbox').insert({ kind: 'email', company_id: j.company_id, payload: { workflow: 'welcome', step: d }, run_at: at.toISOString() })
        }
      } else if (j.kind === 'payment_paid' || j.kind === 'payment_failed') {
        const wf = j.kind
        const steps = await enabled(db, wf)
        const { data: p } = await db.from('payments').select('amount, currency, platform_invoice_id').eq('id', j.payload.payment_id).single()
        if (steps && p) for (const d of steps) {
          const at = new Date(); at.setDate(at.getDate() + d)
          await db.from('outbox').insert({ kind: 'email', company_id: j.company_id, payload: { workflow: wf, step: d, amount: money(Number(p.amount), p.currency), platform_invoice_id: p.platform_invoice_id }, run_at: at.toISOString() })
        }
      } else if (j.kind === 'email') {
        const wf = j.payload.workflow as string
        // Relance d'échec : inutile si la facture a été payée entre-temps
        if (wf === 'payment_failed' && j.payload.platform_invoice_id) {
          const { data: pi } = await db.from('platform_invoices').select('status').eq('id', j.payload.platform_invoice_id).single()
          if (pi?.status === 'paid') { await db.from('outbox').update({ status: 'done' }).eq('id', j.id); continue }
        }
        const r = await lifecycleEmail(db, wf, j.company_id, j.payload.amount ? { amount: String(j.payload.amount) } : {})
        if (r !== 'ok') err = r ?? 'error'
      }
    } catch (e) { err = String(e) }
    await db.from('outbox').update({ status: err ? (j.attempts >= 4 ? 'failed' : 'pending') : 'done', attempts: j.attempts + 1, last_error: err, run_at: err ? new Date(Date.now() + 15 * 60e3).toISOString() : j.run_at }).eq('id', j.id)
  }
}

async function dailyScans(db: DB) {
  // Fins d'essai : J-3 et J0
  const trial = await enabled(db, 'trial_ending')
  if (trial) for (const d of trial) {
    const day = new Date(); day.setDate(day.getDate() - d)
    const { data: cos } = await db.from('companies').select('id').eq('status', 'trial').eq('trial_ends_at', iso(day))
    for (const c of cos ?? []) await lifecycleEmail(db, 'trial_ending', c.id)
  }
  // Propriétaires inactifs
  const inactive = await enabled(db, 'inactive')
  if (inactive) {
    const { data: rows } = await db.rpc('inactive_owners', { days: inactive[0] })
    for (const r of (rows ?? []) as { company_id: string }[]) {
      const since = new Date(); since.setDate(since.getDate() - 30)
      const { count } = await db.from('message_log').select('*', { count: 'exact', head: true }).eq('company_id', r.company_id).eq('workflow', 'inactive').gte('created_at', since.toISOString())
      if (!count) await lifecycleEmail(db, 'inactive', r.company_id)
    }
  }
  // Relances des factures clients, société par société
  const { data: settings } = await db.from('company_settings').select('company_id, legal_name, reminder_before_days, reminder_on_due, reminder_after_days')
  for (const s of settings ?? []) {
    const { data: invs } = await db.from('invoices').select('id, due_at, status').eq('company_id', s.company_id).eq('kind', 'invoice').in('status', ['sent', 'overdue']).not('due_at', 'is', null)
    for (const inv of invs ?? []) {
      const diff = Math.round((Date.parse(inv.due_at) - Date.parse(iso(new Date()))) / 864e5)  // jours avant (+) ou après (-) l'échéance
      if (diff < 0 && inv.status === 'sent') await db.from('invoices').update({ status: 'overdue' }).eq('id', inv.id)
      let step: string | null = null, offset = 0
      if (s.reminder_before_days > 0 && diff === s.reminder_before_days) { step = 'before'; offset = s.reminder_before_days }
      else if (s.reminder_on_due && diff === 0) step = 'due'
      else if (diff < 0 && (s.reminder_after_days as number[]).includes(-diff)) { step = 'after'; offset = -diff }
      if (step) await sendInvoiceReminder(db, inv.id, step, offset)
    }
  }
}

/** Relance une facture (email et/ou WhatsApp selon la fiche client). Les doublons sont bloqués par un index unique. */
async function sendInvoiceReminder(db: DB, invoiceId: string, step: string, offset: number) {
  const { data: inv } = await db.from('invoices').select('id, company_id, kind, status, number, amount_ttc, due_at, pay_token, client_id, clients(id, name, email, phone, whatsapp, reminders_enabled, reminder_channel, language)').eq('id', invoiceId).single()
  // deno-lint-ignore no-explicit-any
  const c = (inv as any)?.clients
  // Un devis, un avoir, un brouillon ou une facture réglée ne se relance pas
  if (inv && (inv.kind !== 'invoice' || !['sent', 'overdue'].includes(inv.status))) return 'not_due'
  if (!inv || !c || (step !== 'manual' && !c.reminders_enabled)) return 'skipped'
  const { data: co } = await db.from('companies').select('currency').eq('id', inv.company_id).single()
  const { data: st } = await db.from('company_settings').select('legal_name').eq('company_id', inv.company_id).single()
  const lang = c.language ?? 'fr'
  const vars = { client: c.name, invoice: inv.number, amount: money(Number(inv.amount_ttc), co?.currency ?? 'MAD'), due: inv.due_at ?? '', link: `${app()}/pay/${inv.pay_token}`, company: st?.legal_name ?? '' }
  const channels = c.reminder_channel === 'both' ? ['email', 'whatsapp'] : [c.reminder_channel]
  const { data: online } = await db.rpc('online_payments_allowed', { company: inv.company_id })
  const out: string[] = []
  for (const ch of channels) {
    // Réserver l'envoi avant d'envoyer : l'index unique empêche un second envoi de la même étape
    const { data: slot, error } = await db.from('reminder_log').insert({ company_id: inv.company_id, invoice_id: inv.id, client_id: c.id, step, offset_days: offset, channel: ch }).select('id').single()
    if (error) { out.push(`${ch}: already sent`); continue }
    let res: { ok: boolean; error?: string }
    if (ch === 'email') {
      if (!c.email) res = { ok: false, error: 'no email' }
      else {
        const { data: tpl } = await db.from('email_templates').select('subject, body').eq('workflow', 'invoice_reminder').eq('lang', lang).single()
        res = await sendEmail(c.email, render(tpl!.subject, vars), render(online ? tpl!.body : tpl!.body.split('\n').filter((l: string) => !l.includes('{{link}}')).join('\n'), vars))
      }
    } else {
      res = c.phone && c.whatsapp ? await sendWhatsApp(c.phone, lang, [vars.client, vars.invoice, vars.amount, vars.due, vars.link]) : { ok: false, error: 'no WhatsApp number' }
    }
    if (res.ok) await db.from('invoices').update({ last_reminder_at: new Date().toISOString() }).eq('id', inv.id)
    await db.from('reminder_log').update({ status: res.ok ? 'sent' : 'failed', error: res.error ?? null }).eq('id', slot.id)
    out.push(`${ch}: ${res.ok ? 'sent' : res.error}`)
  }
  return out.join(', ')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = admin()
  try {
    // Relance manuelle depuis la fiche client ou la facturation (propriétaire : l'opérateur n'a pas accès aux factures)
    if (req.headers.get('Authorization') && req.headers.get('x-cron-secret') !== env('CRON_SECRET')) {
      const { user } = await caller(req)
      if (!user) return json({ error: 'not signed in' }, 401)
      const { invoice_id } = await req.json()
      const { data: me } = await db.from('profiles').select('company_id, role, active').eq('id', user.id).single()
      const { data: inv } = await db.from('invoices').select('company_id').eq('id', invoice_id).maybeSingle()
      if (!me?.active || me.role !== 'owner' || inv?.company_id !== me.company_id) return json({ error: 'forbidden' }, 403)
      return json({ result: await sendInvoiceReminder(db, invoice_id, 'manual', Date.now() % 100000) })
    }
    if (req.headers.get('x-cron-secret') !== env('CRON_SECRET')) return json({ error: 'forbidden' }, 403)
    await processOutbox(db)
    if (new URL(req.url).searchParams.get('daily') === '1') await dailyScans(db)
    return json({ ok: true })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})
