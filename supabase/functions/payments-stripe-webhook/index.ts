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

  // Carte enregistrée pour l'abonnement (aucun débit) : seulement avec les clés de TUFU
  const setup = event.data.object as Stripe.Checkout.Session
  if (event.type === 'checkout.session.completed' && setup.mode === 'setup') {
    if (account === 'platform' && setup.metadata?.kind === 'card_setup' && setup.setup_intent) {
      const { data: owner } = await db.from('billing_customers').select('company_id').eq('stripe_customer_id', String(setup.customer)).maybeSingle()
      const si = await stripe.setupIntents.retrieve(String(setup.setup_intent), { expand: ['payment_method'] })
      const pm = si.payment_method as Stripe.PaymentMethod | null
      if (owner && pm?.card) {
        await db.from('payment_methods').update({ is_default: false }).eq('company_id', owner.company_id).eq('is_default', true)
        const { error } = await db.from('payment_methods').upsert({ company_id: owner.company_id, brand: pm.card.brand, last4: pm.card.last4, exp_month: pm.card.exp_month, exp_year: pm.card.exp_year, provider_id: pm.id, is_default: true, status: 'active' }, { onConflict: 'provider_id' })
        if (error) return new Response('not saved', { status: 500 }) // Stripe renverra la notification
        await db.from('companies').update({ pay_method: 'card' }).eq('id', owner.company_id)
      }
    }
    return new Response('ok')
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object as Stripe.Checkout.Session
    if (s.payment_status === 'paid' && s.metadata?.payment_id) {
      // 4 derniers chiffres pour l'historique ; leur absence ne bloque jamais le paiement
      const pi = s.payment_intent ? await stripe.paymentIntents.retrieve(String(s.payment_intent), { expand: ['latest_charge'] }).catch(() => null) : null
      const card = (pi?.latest_charge as Stripe.Charge | null)?.payment_method_details?.card
      await markPaid(db, s.metadata.payment_id, String(s.payment_intent ?? s.id), { id: s.id }, { brand: card?.brand, last4: card?.last4 })
    }
  }
  if (event.type === 'checkout.session.async_payment_failed' || event.type === 'checkout.session.expired') {
    const s = event.data.object as Stripe.Checkout.Session
    if (s.metadata?.payment_id) await markFailed(db, s.metadata.payment_id, { id: s.id, type: event.type })
  }
  return new Response('ok')
})
