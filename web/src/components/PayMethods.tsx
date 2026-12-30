import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import i18n, { day, dateTime } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import { cardName, cardState, cash, isManual, MANUAL, methodName, payFilter, type Bank, type Bill, type Card, type Method, type Payment } from '../lib/bills'
import { usePaged } from '../lib/paged'
import BankDetails from './BankDetails'
import Chip from './Chip'
import Icon from './Icon'

export interface CardAccess { card: boolean; save: boolean; provider: 'cmi' | 'stripe' }

/** Abonnement > Paiement : moyen préféré, cartes enregistrées, paiement automatique et historique des paiements. */
export default function PayMethods({ company, method, autopay, access, bank, payments, bills, reload }: { company: string; method: Method | null; autopay: boolean; access: CardAccess | null; bank: Bank | null; payments: Payment[]; bills: Bill[]; reload: () => void }) {
  const { t } = useTranslation()
  const [cards, setCards] = useState<Card[]>([])
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const load = useCallback(async () => { setCards(((await supabase.from('payment_methods').select('*').eq('company_id', company).order('created_at', { ascending: false })).data ?? []) as Card[]) }, [company])
  useEffect(() => { load(); addEventListener('tufu-refresh', load); return () => removeEventListener('tufu-refresh', load) }, [load])
  // Retour de Stripe : la carte arrive par une notification serveur, quelques secondes après
  useEffect(() => {
    if (new URLSearchParams(location.search).get('card') !== 'ok') return
    setMsg(t('bill.cardAdding'))
    const timers = [2000, 5000, 10000].map((ms) => setTimeout(load, ms))
    return () => timers.forEach(clearTimeout)
  }, [load, t])

  const act = async (body: object) => {
    setBusy(true); setErr(''); setMsg('')
    const { data, error } = await supabase.functions.invoke('payment-methods', { body: { ...body, lang: i18n.language } })
    setBusy(false)
    if (error || data?.error) { setErr(friendlyError({ message: String(data?.error ?? error?.message) }).message); return }
    if (data?.url) { location.href = data.url; return }
    load(); reload()
  }
  const save = async (patch: { pay_method?: Method; autopay?: boolean }) => {
    setErr('')
    const { error } = await supabase.from('companies').update(patch).eq('id', company)
    if (error) setErr(friendlyError(error).message); else { setMsg(t('settings.saved')); reload() }
  }
  const cancel = async (id: string) => { const { error } = await supabase.rpc('cancel_declared_payment', { p_id: id }); if (error) setErr(friendlyError(error).message); reload() }
  const hist = usePaged(payments, null, '', payFilter(t))
  const last = payments.find((p) => p.card_last4)
  const ready = (k: Method) => (k === 'card' ? !!access?.card : k === 'transfer' ? !!bank : true)
  const num = (id: string | null) => bills.find((b) => b.id === id)?.number ?? '—'

  return (
    <>
      {msg && <p className="note" role="status">{msg}</p>}
      {err && <p className="errbox" role="alert">{err}</p>}
      <div className="pmg">
        {(['card', ...MANUAL] as Method[]).map((k) => (
          <article key={k} className={`card pm${method === k ? ' on' : ''}`}>
            <div className="hrow"><h2><Icon name={k === 'card' ? 'subscription' : k === 'transfer' ? 'company' : k === 'cheque' ? 'docs' : 'coins'} />{t(k === 'card' ? 'bill.card' : `pm.${k}`)}</h2><Chip tone={ready(k) ? 'ok' : 'delivered'}>{t(ready(k) ? 'bill.available' : 'bill.soon')}</Chip></div>
            <p className="note">{t(k === 'card' ? (access?.save ? 'bill.cardSaved' : access?.card ? 'bill.cardCmi' : 'bill.cardOff') : `bill.how.${k}`)}</p>
            {k === 'transfer' && <BankDetails bank={bank} />}
            {k === 'card' && <>
              {cards.map((c) => { const [tone, key] = cardState(c); return (
                <div key={c.id} className="cardr">
                  <div><b><bdi dir="ltr">{cardName(c.brand, c.last4)}</bdi></b><small>{t('bill.expires')} <bdi dir="ltr">{String(c.exp_month).padStart(2, '0')}/{c.exp_year}</bdi></small></div>
                  <Chip tone={tone}>{t(key)}</Chip>
                  <span className="acts">{c.is_default ? <small>{t('bill.cardMain')}</small> : <button className="btn ghost sm" disabled={busy} onClick={() => act({ action: 'default', id: c.id })}>{t('bill.makeMain')}</button>}<button className="btn ghost sm" disabled={busy} onClick={() => act({ action: 'remove', id: c.id })}>{t('bill.removeCard')}</button></span>
                </div>) })}
              {!cards.length && last && <p>{t('bill.lastCard')} <b><bdi dir="ltr">{cardName(last.card_brand, last.card_last4)}</bdi></b>, {day(last.created_at)}</p>}
              {access?.save && <button className="btn em sm" disabled={busy} onClick={() => act({ action: 'add' })}><Icon name="plus" size={16} />{t('bill.addCard')}</button>}
              {access?.save && cards.length > 0 && <label className="autop"><input type="checkbox" checked={autopay} onChange={(e) => save({ autopay: e.target.checked })} /><span><b>{t('bill.autopay')}</b><small>{t('bill.autopayHelp')}</small></span></label>}
            </>}
            <div className="pfoot">{method === k ? <span className="pmon"><Icon name="check" size={18} />{t('bill.preferred')}</span> : <button className="btn ghost sm" disabled={!ready(k)} onClick={() => save({ pay_method: k })}>{t('bill.prefer')}</button>}</div>
          </article>
        ))}
      </div>
      <div className="card scroll">
        <h2>{t('bill.payHistory')}</h2>
        {hist.tools}
        <table className="stack">
          <thead><tr><th>{t('f.date')}</th><th>{t('f.invoice')}</th><th>{t('pm.title')}</th><th>{t('bill.reference')}</th><th className="num">{t('bill.amount')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {hist.view.map((p) => (
              <tr key={p.id}>
                <td data-l={t('f.date')}>{isManual(p.provider) && p.paid_on ? day(p.paid_on) : dateTime(p.created_at)}</td><td data-l={t('f.invoice')}><bdi dir="ltr">{num(p.platform_invoice_id)}</bdi></td>
                <td data-l={t('pm.title')}>{methodName(p)}{p.card_last4 && <div className="note"><bdi dir="ltr">{cardName(p.card_brand, p.card_last4)}</bdi></div>}</td>
                <td data-l={t('bill.reference')}>{isManual(p.provider) ? p.provider_ref ?? '—' : '—'}</td>
                <td data-l={t('bill.amount')} className="num">{cash(Number(p.amount), p.currency)}</td>
                <td data-l={t('f.status')}><Chip tone={p.status === 'paid' ? 'ok' : p.status === 'failed' ? 'bad' : 'warn'}>{t(p.status === 'pending' && isManual(p.provider) ? 'bill.waiting' : `pay.${p.status}`)}</Chip>{p.note && <div className="note">{p.note}</div>}</td>
                <td>{p.status === 'pending' && isManual(p.provider) && <span className="acts"><button className="btn ghost sm" onClick={() => cancel(p.id)}>{t('common.cancel')}</button></span>}</td>
              </tr>
            ))}
            {!hist.view.length && <tr><td colSpan={7}>{payments.length ? hist.none : t('bill.noPay')}</td></tr>}
          </tbody>
        </table>
        {hist.pager}
      </div>
    </>
  )
}
