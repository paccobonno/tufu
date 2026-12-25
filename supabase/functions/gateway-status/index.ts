// Portail > Passerelles : état de la connexion API de chaque passerelle (sans jamais renvoyer les clés).
// POST { test: 'stripe' | 'cmi' | 'email' } lance un test de connexion.
import Stripe from 'npm:stripe@17'
import { admin, caller, cors, env, json } from '../_shared/http.ts'
import { sendEmail } from '../_shared/messaging.ts'
import { CMI_TEST_URL, cmiHash } from '../_shared/cmi.ts'

const mask = (v: string) => (v ? `${v.slice(0, 4)}••••${v.slice(-2)}` : '')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const { client, user } = await caller(req)
  if (!user) return json({ error: 'not signed in' }, 401)
  const { data: ok } = await client.rpc('is_platform_admin')
  if (!ok) return json({ error: 'platform admin only (2FA required)' }, 403)

  const fn = `${env('SUPABASE_URL')}/functions/v1`
  const cmiUrl = env('CMI_GATEWAY_URL', CMI_TEST_URL)
  const sk = env('STRIPE_SECRET_KEY')
  const status = {
    cmi: {
      configured: !!(env('CMI_CLIENT_ID') && env('CMI_STORE_KEY')),
      mode: cmiUrl.includes('test') ? 'test' : 'live',
      client_id: mask(env('CMI_CLIENT_ID')),
      gateway_url: cmiUrl,
      callback_url: `${fn}/payments-cmi-callback?account=platform`,
      signature: 'SHA-512 ver3 · 3D_PAY_HOSTING · 504 (MAD)',
    },
    stripe: {
      configured: !!sk,
      mode: sk.startsWith('sk_live') ? 'live' : 'test',
      webhook_secret_set: !!env('STRIPE_WEBHOOK_SECRET'),
      webhook_url: `${fn}/payments-stripe-webhook?account=platform`,
      events: ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired'],
    },
    messaging: { email: !!env('RESEND_API_KEY'), whatsapp: !!(env('WHATSAPP_TOKEN') && env('WHATSAPP_PHONE_ID')) },
    agent: { claude: !!env('ANTHROPIC_API_KEY'), github: !!(env('GITHUB_REPO') && env('GITHUB_TOKEN')) },
  }

  let test: { ok: boolean; ms: number; detail: string } | null = null
  if (req.method === 'POST') {
    const { test: which } = await req.json()
    const t0 = Date.now()
    try {
      if (which === 'stripe') {
        const b = await new Stripe(sk).balance.retrieve()
        test = { ok: true, ms: Date.now() - t0, detail: `livemode=${b.livemode}` }
      } else if (which === 'email') {
        // Toujours à l'administrateur connecté, jamais à une adresse saisie
        const r = user.email ? await sendEmail(user.email, 'Test TUFU', 'Les emails de TUFU fonctionnent.') : { ok: false, error: 'no email' }
        test = { ok: r.ok, ms: Date.now() - t0, detail: r.ok ? `→ ${user.email}` : String(r.error) }
      } else {
        // CMI n'expose pas d'API de test publique : on vérifie la configuration, la signature et l'accès à la page
        const h = await cmiHash({ clientid: env('CMI_CLIENT_ID'), oid: 'test', amount: '1.00' }, env('CMI_STORE_KEY'))
        const r = await fetch(cmiUrl, { method: 'HEAD' }).catch(() => null)
        test = { ok: status.cmi.configured && !!r, ms: Date.now() - t0, detail: `hash=${h.slice(0, 8)}… page=${r?.status ?? 'unreachable'}` }
      }
    } catch (e) { test = { ok: false, ms: Date.now() - t0, detail: String(e).slice(0, 200) } }
    await admin().from('audit_log').insert({ actor: user.id, actor_kind: 'admin', action: 'gateway_test', target: which, details: test })
  }
  return json({ status, test })
})
