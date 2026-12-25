import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { CMI_TEST_URL } from './cmi.ts'
import { env } from './http.ts'

export interface GatewayKeys {
  provider: 'cmi' | 'stripe'
  cmi?: { clientId: string; storeKey: string; url: string }
  stripe?: { secretKey: string; webhookSecret: string }
}

/** « platform » = les clés de TUFU (abonnements) ; sinon l'id de la société (ses propres factures). */
export async function keysFor(db: SupabaseClient, account: string, provider?: 'cmi' | 'stripe'): Promise<GatewayKeys | null> {
  if (account === 'platform') {
    const p = provider ?? 'cmi'
    return p === 'cmi'
      ? { provider: 'cmi', cmi: { clientId: env('CMI_CLIENT_ID'), storeKey: env('CMI_STORE_KEY'), url: env('CMI_GATEWAY_URL', CMI_TEST_URL) } }
      : { provider: 'stripe', stripe: { secretKey: env('STRIPE_SECRET_KEY'), webhookSecret: env('STRIPE_WEBHOOK_SECRET') } }
  }
  const { data: a } = await db.from('payment_accounts').select('*').eq('company_id', account).eq('enabled', true).maybeSingle()
  if (!a) return null
  return a.provider === 'cmi'
    ? { provider: 'cmi', cmi: { clientId: a.cmi_client_id, storeKey: a.cmi_store_key, url: a.cmi_gateway_url || CMI_TEST_URL } }
    : { provider: 'stripe', stripe: { secretKey: a.stripe_secret_key, webhookSecret: a.stripe_webhook_secret } }
}

/** Carte pour payer TUFU : ouverte si l'interrupteur du portail est activé et la passerelle configurée. `save` = carte enregistrable. */
export async function platformCard(db: SupabaseClient, gateway: string | undefined, currency: string) {
  const provider: 'cmi' | 'stripe' = gateway === 'stripe' || currency !== 'MAD' ? 'stripe' : 'cmi'
  const { data } = await db.from('platform_settings').select('card_payments').single()
  const ready = provider === 'cmi' ? !!(env('CMI_CLIENT_ID') && env('CMI_STORE_KEY')) : !!(env('STRIPE_SECRET_KEY') && env('STRIPE_WEBHOOK_SECRET'))
  const card = !!data?.card_payments && ready
  return { card, save: card && provider === 'stripe', provider }
}

export interface CardInfo { brand?: string | null; last4?: string | null }

/**
 * Le paiement appartient-il au compte qui a signé la notification ?
 * Sans ce contrôle, une société pourrait valider son abonnement TUFU avec ses propres clés marchandes.
 */
export const belongsTo = (p: { purpose: string; company_id: string }, account: string) =>
  p.purpose === 'subscription' ? account === 'platform' : p.company_id === account

/** Marque un paiement payé et répercute sur la facture d'abonnement ou la facture client. */
export async function markPaid(db: SupabaseClient, paymentId: string, providerRef: string, raw: unknown, card: CardInfo = {}) {
  const { data: p } = await db.from('payments').update({ status: 'paid', provider_ref: providerRef, raw, card_brand: card.brand ?? null, card_last4: card.last4 ?? null, updated_at: new Date().toISOString() })
    .eq('id', paymentId).neq('status', 'paid').select().maybeSingle()
  if (!p) return  // déjà traité (les passerelles peuvent renvoyer la notification)
  if (p.purpose === 'subscription' && p.platform_invoice_id) {
    await db.from('platform_invoices').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', p.platform_invoice_id)
    await db.from('companies').update({ status: 'active' }).eq('id', p.company_id).in('status', ['trial', 'past_due', 'suspended'])
  }
  if (p.purpose === 'invoice' && p.invoice_id) {
    await db.from('invoices').update({ status: 'paid', payment_method: 'card' }).eq('id', p.invoice_id)
  }
  await db.from('audit_log').insert({ actor_kind: 'system', action: 'payment_paid', target: p.company_id, details: { payment: p.id, provider: p.provider, amount: p.amount, currency: p.currency } })
}

export async function markFailed(db: SupabaseClient, paymentId: string, raw: unknown) {
  const { data: p } = await db.from('payments').update({ status: 'failed', raw, updated_at: new Date().toISOString() })
    .eq('id', paymentId).eq('status', 'pending').select().maybeSingle()
  if (p?.platform_invoice_id) await db.from('platform_invoices').update({ status: 'failed' }).eq('id', p.platform_invoice_id).eq('status', 'open')
}
