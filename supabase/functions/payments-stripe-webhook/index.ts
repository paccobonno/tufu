// Webhook Stripe : la signature est vérifiée avant tout traitement.
// URL à déclarer dans Stripe : .../payments-stripe-webhook?account=platform (ou ?account=<id société>)
import Stripe from 'npm:stripe@17'
import { admin } from '../_shared/http.ts'
import { belongsTo, keysFor, markFailed, markPaid } from '../_shared/accounts.ts'

Deno.serve(async (req) => {
  const db = admin()
  const account = new URL(req.url).searchParams.get('account') ?? 'platform'
  const keys = await keysFor(db, account, 'stripe')
  if (!keys?.stripe?.secretKey || !keys.stripe.webhookSecret) return new Response('not configured', { status: 400 })

  const stripe = new Stripe(keys.stripe.secretKey)
  const raw = await req.text()
  let event: Stripe.Event
  try {
    event = await stripe.webhooks.constructEventAsync(raw, req.headers.get('stripe-signature') ?? '', keys.stripe.webhookSecret)
  } catch {
    return new Response('bad signature', { status: 400 })
  }

  // Le paiement doit appartenir au compte dont la clé a signé la notification
  const sid = (event.data.object as Stripe.Checkout.Session).metadata?.payment_id
  if (sid) {
    const { data: pay } = await db.from('payments').select('id, amount, currency, purpose, company_id').eq('id', sid).maybeSingle()
    if (!pay || !belongsTo(pay, account)) return new Response('unknown payment', { status: 400 })
    const s = event.data.object as Stripe.Checkout.Session
    if (s.payment_status === 'paid' && (s.amount_total !== Math.round(Number(pay.amount) * 100) || s.currency?.toUpperCase() !== pay.currency)) return new Response('amount mismatch', { status: 400 })
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object as Stripe.Checkout.Session
    if (s.payment_status === 'paid' && s.metadata?.payment_id) await markPaid(db, s.metadata.payment_id, String(s.payment_intent ?? s.id), { id: s.id })
  }
  if (event.type === 'checkout.session.async_payment_failed' || event.type === 'checkout.session.expired') {
    const s = event.data.object as Stripe.Checkout.Session
    if (s.metadata?.payment_id) await markFailed(db, s.metadata.payment_id, { id: s.id, type: event.type })
  }
  return new Response('ok')
})
