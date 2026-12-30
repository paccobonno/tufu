import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { friendlyError } from '../../lib/errors'
import { dateTime, day } from '../../lib/i18n'
import { BANK_FIELDS, billFilter, billParts, billState, billTone, cardName, cash, isManual, payFilter, MANUAL, methodName, unpaid, type Bank, type Bill, type Payment } from '../../lib/bills'
import { usePaged } from '../../lib/paged'
import { fetchAll } from '../../lib/data'
import Chip from '../../components/Chip'
import Icon from '../../components/Icon'
import PageHead from '../../components/PageHead'
import PlanRequests from '../../components/PlanRequests'

type Act = { kind: 'yes' | 'no'; pay: Payment } | { kind: 'record'; bill: Bill }

export default function Payments() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Payment[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [plans, setPlans] = useState<Record<string, string>>({})
  const [bank, setBank] = useState<Bank | null>(null)
  const [act, setAct] = useState<Act | null>(null)
  const [err, setErr] = useState(''), [bankMsg, setBankMsg] = useState(''), [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    const [p, b] = await Promise.all([
      fetchAll<Payment>((a, b) => supabase.from('payments').select('*').order('created_at', { ascending: false }).order('id').range(a, b)).catch(() => [] as Payment[]),
      fetchAll<Bill>((a, b) => supabase.from('platform_invoices').select('*').order('created_at', { ascending: false }).order('id').range(a, b)).catch(() => [] as Bill[]),
    ])
    setRows(p); setBills(b)
  }, [])
  useEffect(() => {
    load()
    supabase.rpc('admin_tenants').then(({ data }) => setNames(Object.fromEntries(((data ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name]))))
    supabase.from('plans').select('id, name').then(({ data }) => setPlans(Object.fromEntries((data ?? []).map((x) => [x.id, x.name]))))
    supabase.from('platform_settings').select('bank').maybeSingle().then(({ data }) => setBank((data?.bank as Bank) ?? {}))
    addEventListener('tufu-refresh', load)
    return () => removeEventListener('tufu-refresh', load)
  }, [load])
  const wait = rows.filter((p) => p.status === 'pending' && isManual(p.provider))
  const num = (id: string | null) => bills.find((b) => b.id === id)?.number ?? '—'
  const open = (a: Act) => { setErr(''); setAct(a) }
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!act) return
    const f = new FormData(e.currentTarget)
    setBusy(true)
    const { error } = act.kind === 'record'
      ? await supabase.rpc('admin_record_payment', { p_invoice: act.bill.id, p_method: f.get('how'), p_reference: String(f.get('ref') ?? '') || null })
      : await supabase.rpc('decide_declared_payment', { p_id: act.pay.id, p_received: act.kind === 'yes', p_note: String(f.get('note') ?? '') || null })
    setBusy(false)
    if (error) setErr(friendlyError(error).message); else { setAct(null); load() }
  }
  const saveBank = async (e: FormEvent) => {
    e.preventDefault()
    const clean = Object.fromEntries(BANK_FIELDS.map((k) => [k, (bank?.[k] ?? '').trim()]).filter(([, v]) => v))
    const { error } = await supabase.from('platform_settings').update({ bank: clean }).eq('id', true)
    setBankMsg(error ? friendlyError(error).message : t('settings.saved'))
  }
  const pdf = async (b: Bill) => { setErr(''); try { const { downloadBillPdf } = await import('../../lib/billPdf'); await downloadBillPdf(b, { company: names[b.company_id], plan: (id) => plans[id] ?? id }) } catch { setErr(t('err.generic')) } }
  const target = act && (act.kind === 'record' ? act.bill : act.pay)
  const bl = usePaged(bills, (b) => [b.number, names[b.company_id], t(billState(b))], '', billFilter(t)), pl = usePaged(rows, (p) => [names[p.company_id], t(`pay.${p.purpose}`), p.provider, p.provider_ref, t(`pay.${p.status}`)], '', payFilter(t))
  return (
    <>
      <PageHead title={t('admin.payments')} sub={t('bill.adminSub')} />
      {err && !act && <p className="errbox" role="alert">{err}</p>}
      {wait.length > 0 && <div className="card scroll" style={{ marginBottom: 16 }}>
        <h2>{t('bill.toConfirm')}<span className="bdg">{wait.length}</span></h2>
        <table className="stack">
          <thead><tr><th>{t('f.date')}</th><th>{t('market.company')}</th><th>{t('f.invoice')}</th><th>{t('pm.title')}</th><th>{t('bill.reference')}</th><th className="num">{t('bill.amount')}</th><th /></tr></thead>
          <tbody>{wait.map((p) => <tr key={p.id}><td data-l={t('f.date')}>{day(p.paid_on ?? p.created_at)}</td><td data-l={t('market.company')}><b>{names[p.company_id] ?? '—'}</b></td><td data-l={t('f.invoice')}><bdi dir="ltr">{num(p.platform_invoice_id)}</bdi></td><td data-l={t('pm.title')}>{methodName(p)}</td><td data-l={t('bill.reference')}>{p.provider_ref ?? '—'}</td><td data-l={t('bill.amount')} className="num"><b>{cash(Number(p.amount), p.currency)}</b></td>
            <td><span className="acts"><button className="btn em sm" onClick={() => open({ kind: 'yes', pay: p })}>{t('bill.received')}</button><button className="btn ghost sm" onClick={() => open({ kind: 'no', pay: p })}>{t('bill.notReceived')}</button></span></td></tr>)}</tbody>
        </table>
      </div>}
      <PlanRequests names={names} />
      <div className="card scroll" style={{ marginBottom: 16 }}>
        <h2>{t('bill.tab.bills')}</h2>
        {bl.tools}
        <table className="stack">
          <thead><tr><th>{t('f.invoice')}</th><th>{t('market.company')}</th><th className="num">{t('pay.subscription')}</th><th className="num">{t('bill.fees')}</th><th className="num">{t('bill.total')}</th><th>{t('f.due')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {bl.view.map((b) => { const x = billParts(b), pending = wait.some((p) => p.platform_invoice_id === b.id); return (
              <tr key={b.id}><td data-l={t('f.invoice')}><b dir="ltr">{b.number}</b></td><td data-l={t('market.company')}>{names[b.company_id] ?? '—'}</td><td data-l={t('pay.subscription')} className="num">{cash(x.plan, b.currency)}</td><td data-l={t('bill.fees')} className="num">{cash(x.fees, b.currency)}</td><td data-l={t('bill.total')} className="num"><b>{cash(Number(b.amount), b.currency)}</b></td><td data-l={t('f.due')}>{day(b.due_at)}</td>
                <td data-l={t('f.status')}><Chip tone={billTone(b)}>{t(billState(b))}</Chip></td>
                <td><span className="acts">{unpaid(b) && !pending && <button className="btn ghost sm" onClick={() => open({ kind: 'record', bill: b })}>{t('bill.markPaid')}</button>}<button className="btn ghost sm" aria-label={`${t('pdf.download')} ${b.number}`} onClick={() => pdf(b)}><Icon name="docs" size={16} />PDF</button></span></td></tr>) })}
            {!bl.view.length && <tr><td colSpan={8}>{bl.none}</td></tr>}
          </tbody>
        </table>
        {bl.pager}
      </div>
      <div className="card scroll">
        <h2>{t('plan.payments')}</h2>
        {pl.tools}
        <table className="stack">
          <thead><tr><th>{t('f.date')}</th><th>{t('market.company')}</th><th>{t('f.type')}</th><th className="num">{t('bill.amount')}</th><th>{t('pm.title')}</th><th>{t('f.ref2')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {pl.view.map((p) => (
              <tr key={p.id}>
                <td data-l={t('f.date')}>{dateTime(p.created_at)}</td><td data-l={t('market.company')}><b>{names[p.company_id] ?? '—'}</b></td>
                <td data-l={t('f.type')}>{t(`pay.${p.purpose}`)}</td><td data-l={t('bill.amount')} className="num">{cash(Number(p.amount), p.currency)}</td>
                <td data-l={t('pm.title')}>{isManual(p.provider) ? methodName(p) : p.provider.toUpperCase()}{p.card_last4 && <div className="note"><bdi dir="ltr">{cardName(p.card_brand, p.card_last4)}</bdi></div>}</td><td data-l={t('f.ref2')}><bdi dir="ltr">{p.provider_ref ?? '—'}</bdi></td>
                <td data-l={t('f.status')}><Chip tone={p.status === 'paid' ? 'ok' : p.status === 'failed' ? 'bad' : 'warn'}>{t(`pay.${p.status}`)}</Chip></td>
              </tr>
            ))}
            {!pl.view.length && <tr><td colSpan={7}>{pl.none}</td></tr>}
          </tbody>
        </table>
        {pl.pager}
      </div>
      {bank && <form className="card" style={{ marginTop: 16 }} onSubmit={saveBank}>
        <h2>{t('bill.bankTitle')}</h2><p className="note">{t('bill.bankHelp')}</p>
        <div className="fg" style={{ marginTop: 12 }}>{BANK_FIELDS.map((k) => <label key={k}>{t(`bill.bank.${k}`)}<input dir="ltr" maxLength={60} autoComplete="off" value={bank[k] ?? ''} onChange={(e) => { setBank({ ...bank, [k]: e.target.value }); setBankMsg('') }} /></label>)}</div>
        {bankMsg && <p className="note" role="status">{bankMsg}</p>}
        <div className="row"><button className="btn em">{t('common.save')}</button></div>
      </form>}
      {act && target && (
        <div className="ov" onClick={(e) => e.target === e.currentTarget && setAct(null)}>
          <form className="dlg sm" onSubmit={submit}>
            <h2>{t(act.kind === 'record' ? 'bill.markPaid' : act.kind === 'yes' ? 'bill.received' : 'bill.notReceived')}</h2>
            <p><b>{names[target.company_id]}</b> · {cash(Number(target.amount), target.currency)}</p>
            {act.kind === 'record' ? <>
              <label>{t('pm.title')}<select name="how">{MANUAL.map((k) => <option key={k} value={k}>{t(`pm.${k}`)}</option>)}</select></label>
              <label>{t('bill.refOptional')}<input name="ref" maxLength={80} /></label>
            </> : act.kind === 'no' ? <label>{t('plan.adminNote')}<textarea name="note" rows={2} maxLength={300} /></label> : <p className="note">{t('bill.receivedHelp')}</p>}
            {err && <p className="errbox" role="alert">{err}</p>}
            <div className="row"><button type="button" className="btn ghost" onClick={() => setAct(null)}>{t('common.cancel')}</button><button className={`btn ${act.kind === 'no' ? 'danger' : 'em'}`} disabled={busy}>{t('bill.confirm')}</button></div>
          </form>
        </div>
      )}
    </>
  )
}
