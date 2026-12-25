import { supabase } from './supabase'

/** Envoie la relance d'une facture et renvoie un message clair : envoyée, ou la raison du refus. */
export async function sendReminder(invoiceId: string, t: (k: string) => string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('automations-run', { body: { invoice_id: invoiceId } })
  if (data?.error === 'demo_only') return t('err.demo_only')
  if (error || data?.error) return t('rem.failed')
  const r = String(data?.result ?? '')
  if (/: sent/.test(r)) return t('rem.sent')
  if (r === 'skipped') return t('rem.noClient')
  if (/no email/.test(r)) return t('rem.noEmail')
  if (/no WhatsApp number/.test(r)) return t('rem.noPhone')
  if (/missing|not configured/.test(r)) return t('rem.notSetUp')
  return t('rem.failed')
}
