import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { startPayment } from '../lib/payments'
import Logo from '../components/Logo'

/** Page publique : le client d'une société TUFU règle une facture par carte. */
export default function PayLink() {
  const { token } = useParams()
  const { t } = useTranslation()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => { setBusy(true); const e = await startPayment({ token }); if (e) { setErr(t('pay.notPayable')); setBusy(false) } }
  return (
    <div className="login"><div className="card" style={{ maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Logo />
      <h1>{t('pay.invoiceTitle')}</h1>
      <button className="btn em" onClick={go} disabled={busy}>{busy ? t('pay.redirecting') : t('pay.payNow')}</button>
      {err && <p className="err">{err}</p>}
    </div></div>
  )
}
