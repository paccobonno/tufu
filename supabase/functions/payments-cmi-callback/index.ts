// Notification serveur à serveur de CMI après le paiement.
// On vérifie la signature, on enregistre le résultat, puis on répond en texte brut :
//   ACTION=POSTAUTH  → paiement accepté et confirmé
//   APPROVED         → notification reçue (paiement refusé par la banque)
//   FAILURE          → signature invalide ou commande inconnue
import { admin } from '../_shared/http.ts'
import { cmiVerify } from '../_shared/cmi.ts'
import { belongsTo, keysFor, markFailed, markPaid } from '../_shared/accounts.ts'

const text = (t: string) => new Response(t, { headers: { 'Content-Type': 'text/plain' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return text('FAILURE')
  const db = admin()
  const account = new URL(req.url).searchParams.get('account') ?? 'platform'
  const form = new URLSearchParams(await req.text())
  const body: Record<string, string> = {}
  form.forEach((v, k) => (body[k] = v))

  const keys = await keysFor(db, account, 'cmi')
  if (!keys?.cmi?.storeKey || !(await cmiVerify(body, keys.cmi.storeKey))) return text('FAILURE')

  const { data: pay } = await db.from('payments').select('id, amount, purpose, company_id').eq('id', body.oid).maybeSingle()
  if (!pay || !belongsTo(pay, account)) return text('FAILURE')

  const approved = body.ProcReturnCode === '00' && Math.abs(Number(body.amount) - Number(pay.amount)) < 0.01
  const { HASH: _h, ...safe } = body
  if (approved) { await markPaid(db, pay.id, body.TransId ?? body.AuthCode ?? '', safe, { brand: body['EXTRA.CARDBRAND'] ?? null, last4: (body.MaskedPan ?? body.maskedCreditCard ?? '').match(/(\d{4})$/)?.[1] ?? null }); return text('ACTION=POSTAUTH') }
  await markFailed(db, pay.id, safe)
  return text('APPROVED')
})
