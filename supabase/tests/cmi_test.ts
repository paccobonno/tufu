// deno test supabase/tests/cmi_test.ts
import { cmiForm, cmiHash, cmiVerify } from '../functions/_shared/cmi.ts'

Deno.test('signature CMI ver3 : valeur de référence', async () => {
  const p = { clientid: '600000000', amount: '1490.00', currency: '504', oid: 'abc', okUrl: 'https://a/ok', failUrl: 'https://a/f', callbackUrl: 'https://a/cb', shopurl: 'https://a', lang: 'fr', rnd: 'r1', storetype: '3D_PAY_HOSTING', hashAlgorithm: 'ver3', TranType: 'PreAuth', email: 'x|y@a.ma', BillToName: 'A\\B', AutoRedirect: 'true', encoding: 'UTF-8' }
  const h = await cmiHash(p, 'TEST|KEY')
  if (h !== 'O8dlr49RTmAdSc+5/HMU7zENV+AF62rx08pwXGF+5iYKJeUl2Qwn/qqcJ1j9qVtxIOsRJa7TLl5SLURm84BTOA==') throw new Error(h)
})

Deno.test('callback : signature valide acceptée, modifiée refusée', async () => {
  const f = await cmiForm({ clientId: '1', storeKey: 'k', amount: 10, orderId: 'o', okUrl: 'https://a', failUrl: 'https://a', callbackUrl: 'https://a', shopUrl: 'https://a', lang: 'fr' })
  const back: Record<string, string> = { ...f, ProcReturnCode: '00', Response: 'Approved' }
  back.HASH = await cmiHash(back, 'k')
  if (!(await cmiVerify(back, 'k'))) throw new Error('valid rejected')
  if (await cmiVerify({ ...back, amount: '1.00' }, 'k')) throw new Error('tampered accepted')
})
