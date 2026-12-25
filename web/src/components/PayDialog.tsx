import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import { startPayment } from '../lib/payments'
import { cash, MANUAL, type Bank, type Bill, type Method } from '../lib/bills'
import BankDetails from './BankDetails'

/** Régler une facture TUFU : carte tout de suite, ou paiement signalé puis confirmé par TUFU. */
export default function PayDialog({ bill, card, bank, preferred, onClose, onDone }: { bill: Bill; card: boolean; bank: Bank | null; preferred: Method | null; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const list: Method[] = [...(card ? ['card' as const] : []), ...MANUAL]
  const [how, setHow] = useState<Method>(preferred && list.includes(preferred) ? preferred : list[0])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setErr('')
    if (how === 'card') { const x = await startPayment({ platform_invoice_id: bill.id }); setBusy(false); if (x) setErr(friendlyError({ message: x }).message); return }
    const { error } = await supabase.rpc('declare_payment', { p_invoice: bill.id, p_method: how, p_reference: String(f.get('ref') ?? '') || null, p_paid_on: String(f.get('on')) })
    setBusy(false)
    if (error) setErr(friendlyError(error).message); else onDone()
  }
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="dlg sm" onSubmit={submit}>
        <h2>{t('pay.payNow')} · {cash(Number(bill.amount), bill.currency)}</h2>
        <p className="note"><bdi dir="ltr">{bill.number}</bdi></p>
        <div className="choice" role="radiogroup" aria-label={t('pm.title')}>
          {list.map((k) => (
            <label key={k} className={how === k ? 'on' : ''}><input type="radio" name="how" checked={how === k} onChange={() => { setHow(k); setErr('') }} />
              <span><b>{t(k === 'card' ? 'bill.card' : `pm.${k}`)}</b><small>{t(`bill.how.${k}`)}</small></span></label>
          ))}
        </div>
        {how === 'transfer' && <BankDetails bank={bank} reference={bill.number} />}
        {how !== 'card' && <>
          <label>{t('bill.paidOn')}<input type="date" name="on" required defaultValue={new Date().toISOString().slice(0, 10)} max={new Date().toISOString().slice(0, 10)} /></label>
          <label>{t(how === 'cheque' ? 'bill.chequeNo' : 'bill.refOptional')}<input name="ref" maxLength={80} required={how === 'cheque'} /></label>
          <p className="note">{t('bill.confirmNote')}</p>
        </>}
        {err && <p className="errbox" role="alert">{err}</p>}
        <div className="row"><button type="button" className="btn ghost" onClick={onClose}>{t('common.cancel')}</button><button className="btn em" disabled={busy}>{t(how === 'card' ? 'bill.payCard' : 'bill.declare')}</button></div>
      </form>
    </div>
  )
}
