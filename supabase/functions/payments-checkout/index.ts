// Démarre un paiement.
//  - Abonnement TUFU : { platform_invoice_id }  (appelant = propriétaire de la société)
//  - Facture d'une société payée par son client : { token }  (lien public, sans connexion)
// Réponse : { provider: 'cmi', action, fields } à poster par le navigateur, ou { provider: 'stripe', url }.
import Stripe from 'npm:stripe@17'
import { admin, caller, cors, env, json } from '../_shared/http.ts'
import { cmiForm } from '../_shared/cmi.ts'
import { keysFor, platformCard } from '../_shared/accounts.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const db = admin()
    const body = await req.json()
    const app = env('APP_URL', 'http://localhost:5173')
    const fn = `${env('SUPABASE_URL')}/functions/v1`
    const lang = String(body.lang ?? 'fr')

    let companyId: string, amount: number, currency: string, account: string, provider: 'cmi' | 'stripe'
    let purpose: 'subscription' | 'invoice', platformInvoiceId: string | null = null, invoiceId: string | null = null
    let label: string, email = '', name = ''

    if (body.token) {
      // Lien public : limiter les essais par adresse IP (30 par heure)
      const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
      const { data: allowed } = await db.rpc('hit_rate_limit', { k: `pay:${ip}`, max_hits: 30, window_seconds: 3600 })
      if (!allowed) return json({ error: 'too many requests' }, 429)
      const { data: inv } = await db.from('invoices').select('id, company_id, kind, number, amount_ttc, status').eq('pay_token', body.token).maybeSingle()
      if (!inv || inv.kind !== 'invoice' || inv.status === 'paid' || inv.status === 'cancelled') return json({ error: 'invoice not payable' }, 404)
      const { data: online } = await db.rpc('online_payments_allowed', { company: inv.company_id })
      if (!online) return json({ error: 'online payment not enabled' }, 400)
      const keys = await keysFor(db, inv.company_id)
      if (!keys) return json({ error: 'online payment not enabled' }, 400)
      const { data: co } = await db.from('companies').select('currency').eq('id', inv.company_id).single()
      companyId = inv.company_id; amount = Number(inv.amount_ttc); currency = co?.currency ?? 'MAD'
      account = inv.company_id; provider = keys.provider; purpose = 'invoice'; invoiceId = inv.id; label = inv.number
    } else {
      const { user } = await caller(req)
      if (!user) return json({ error: 'not signed in' }, 401)
      const { data: me } = await db.from('profiles').select('company_id, role, email, full_name').eq('id', user.id).single()
      if (!me || me.role !== 'owner') return json({ error: 'owner only' }, 403)
      const { data: pi } = await db.from('platform_invoices').select('*').eq('id', body.platform_invoice_id).eq('company_id', me.company_id).maybeSingle()
      if (!pi || pi.status === 'paid' || pi.status === 'void') return json({ error: 'invoice not payable' }, 404)
      // Virement, chèque ou espèces déjà signalé : ne pas faire payer deux fois
      const { count: declared } = await db.from('payments').select('id', { count: 'exact', head: true }).eq('platform_invoice_id', pi.id).eq('status', 'pending').in('provider', ['transfer', 'cheque', 'cash'])
      if (declared) return json({ error: 'payment_declared' }, 409)
      const { data: co } = await db.from('companies').select('gateway').eq('id', me.company_id).single()
      if (!(await platformCard(db, co?.gateway, pi.currency)).card) return json({ error: 'card_unavailable' }, 400)
      companyId = me.company_id; amount = Number(pi.amount); currency = pi.currency; account = 'platform'
      provider = co?.gateway === 'stripe' ? 'stripe' : 'cmi'; purpose = 'subscription'; platformInvoiceId = pi.id
      label = `TUFU ${pi.number}`; email = me.email ?? user.email ?? ''; name = me.full_name
    }
    // CMI encaisse en dirhams : une facture en euros ou en dollars passe par Stripe
    if (provider === 'cmi' && currency !== 'MAD') provider = 'stripe'

    const keys = await keysFor(db, account, provider)
    const { data: pay, error } = await db.from('payments').insert({
      company_id: companyId, purpose, platform_invoice_id: platformInvoiceId, invoice_id: invoiceId,
      provider, amount, currency,
    }).select().single()
    if (error) return json({ error: error.message }, 400)

    const back = `${app}/pay/result?payment=${pay.id}`
    if (provider === 'cmi') {
      if (!keys?.cmi?.clientId || !keys.cmi.storeKey) return json({ error: 'CMI not configured' }, 400)
      const fields = await cmiForm({
        clientId: keys.cmi.clientId, storeKey: keys.cmi.storeKey, amount, orderId: pay.id, email, name, lang,
        okUrl: `${back}&ok=1`, failUrl: `${back}&ok=0`, shopUrl: app,
        callbackUrl: `${fn}/payments-cmi-callback?account=${account}`,
      })
      return json({ provider, action: keys.cmi.url, fields })
    }

    if (!keys?.stripe?.secretKey) return json({ error: 'Stripe not configured' }, 400)
    const stripe = new Stripe(keys.stripe.secretKey)
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ quantity: 1, price_data: { currency: currency.toLowerCase(), unit_amount: Math.round(amount * 100), product_data: { name: label } } }],
      customer_email: email || undefined,
      success_url: `${back}&ok=1`,
      cancel_url: `${back}&ok=0`,
      metadata: { payment_id: pay.id, account },
      locale: (['fr', 'en', 'es'].includes(lang) ? lang : 'auto') as Stripe.Checkout.SessionCreateParams.Locale,
    })
    await db.from('payments').update({ provider_ref: session.id }).eq('id', pay.id)
    return json({ provider, url: session.url })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})
