// CMI (Centre Monétique Interbancaire, Maroc) — page de paiement hébergée 3D Secure.
// Signature « ver3 » : paramètres triés par nom (sans tenir compte de la casse), sauf HASH et encoding,
// valeurs échappées (\ et |), jointes par « | », clé du magasin ajoutée à la fin, SHA-512, puis base64.

export const CMI_TEST_URL = 'https://testpayment.cmi.co.ma/fim/est3Dgate'

const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/\|/g, '\\|')

export async function cmiHash(params: Record<string, string>, storeKey: string): Promise<string> {
  const keys = Object.keys(params)
    .filter((k) => !['hash', 'encoding'].includes(k.toLowerCase()))
    .sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0))
  const plain = keys.map((k) => esc(String(params[k] ?? '').trim())).join('|') + '|' + esc(storeKey)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-512', new TextEncoder().encode(plain)))
  let bin = ''
  digest.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin)
}

/** Champs du formulaire à poster vers CMI (le navigateur du client les envoie). */
export async function cmiForm(o: {
  clientId: string; storeKey: string; amount: number; orderId: string; email?: string; name?: string
  okUrl: string; failUrl: string; callbackUrl: string; shopUrl: string; lang: string
}) {
  const fields: Record<string, string> = {
    clientid: o.clientId,
    amount: o.amount.toFixed(2),
    currency: '504',                 // dirham marocain (code ISO 4217 numérique)
    oid: o.orderId,
    okUrl: o.okUrl,
    failUrl: o.failUrl,
    callbackUrl: o.callbackUrl,
    shopurl: o.shopUrl,
    lang: ['fr', 'ar', 'en'].includes(o.lang) ? o.lang : 'fr',
    rnd: crypto.randomUUID().replace(/-/g, ''),
    storetype: '3D_PAY_HOSTING',
    hashAlgorithm: 'ver3',
    TranType: 'PreAuth',
    email: o.email ?? '',
    BillToName: o.name ?? '',
    AutoRedirect: 'true',
    encoding: 'UTF-8',
  }
  fields.HASH = await cmiHash(fields, o.storeKey)
  return fields
}

/** Vérifie la signature renvoyée par CMI dans le callback (comparaison en temps constant). */
export async function cmiVerify(body: Record<string, string>, storeKey: string): Promise<boolean> {
  const received = body.HASH ?? body.hash ?? ''
  const expected = await cmiHash(body, storeKey)
  if (received.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ received.charCodeAt(i)
  return diff === 0
}
