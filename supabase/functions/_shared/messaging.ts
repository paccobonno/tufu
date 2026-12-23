// Envoi des messages : email via Resend, WhatsApp via l'API WhatsApp Cloud (Meta).
// WhatsApp exige un modèle de message approuvé pour écrire en premier à un client.
import { env } from './http.ts'

export const render = (tpl: string, vars: Record<string, string>) =>
  tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] ?? m)

export async function sendEmail(to: string, subject: string, text: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  const key = env('RESEND_API_KEY')
  if (!key) return { ok: false, error: 'RESEND_API_KEY missing' }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('MAIL_FROM', 'TUFU <no-reply@tufu.ma>'), to: [to], subject, text }),
  })
  const j = await r.json().catch(() => ({}))
  return r.ok ? { ok: true, id: j.id } : { ok: false, error: j.message ?? `HTTP ${r.status}` }
}

/** Numéro marocain « 06 12 34 56 78 » → « 212612345678 » (format international sans +). */
export const toE164 = (phone: string) => {
  const d = phone.replace(/\D/g, '')
  if (d.startsWith('00')) return d.slice(2)
  if (d.startsWith('0') && d.length === 10) return '212' + d.slice(1)
  return d
}

export async function sendWhatsApp(phone: string, lang: string, params: string[]): Promise<{ ok: boolean; id?: string; error?: string }> {
  const token = env('WHATSAPP_TOKEN'), phoneId = env('WHATSAPP_PHONE_ID'), template = env('WHATSAPP_REMINDER_TEMPLATE')
  if (!token || !phoneId || !template) return { ok: false, error: 'WhatsApp not configured' }
  const r = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to: toE164(phone), type: 'template',
      template: { name: template, language: { code: lang }, components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }] },
    }),
  })
  const j = await r.json().catch(() => ({}))
  return r.ok ? { ok: true, id: j.messages?.[0]?.id } : { ok: false, error: j.error?.message ?? `HTTP ${r.status}` }
}
