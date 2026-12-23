import { supabase } from './supabase'
import i18n from './i18n'

/** Lance un paiement : poste le formulaire signé vers CMI ou redirige vers Stripe Checkout. */
export async function startPayment(body: { platform_invoice_id?: string; token?: string }): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke('payments-checkout', { body: { ...body, lang: i18n.language } })
  if (error || data?.error) return String(data?.error ?? error?.message)
  if (data.provider === 'stripe' && data.url) { location.href = data.url; return null }
  if (data.provider === 'cmi') {
    const form = document.createElement('form')
    form.method = 'POST'; form.action = data.action
    for (const [k, v] of Object.entries(data.fields as Record<string, string>)) {
      const input = document.createElement('input'); input.type = 'hidden'; input.name = k; input.value = v; form.appendChild(input)
    }
    document.body.appendChild(form); form.submit()
    return null
  }
  return 'unknown provider'
}
