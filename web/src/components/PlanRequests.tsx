import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { day, money } from '../lib/i18n'
import { friendlyError } from '../lib/errors'
import { changeTone, type PlanChange, type Quote } from '../lib/plan'
import { usePaged } from '../lib/paged'
import Chip from './Chip'
import PlanChangeText from './PlanChangeText'

/** Portail : demandes de changement d'offre à approuver ou refuser. */
export default function PlanRequests({ names }: { names: Record<string, string> }) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<PlanChange[]>([])
  const [plans, setPlans] = useState<Record<string, string>>({})
  const [act, setAct] = useState<{ r: PlanChange; approve: boolean } | null>(null)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    setRows(((await supabase.from('plan_changes').select('*').order('created_at', { ascending: false }).limit(100)).data ?? []) as PlanChange[])
    dispatchEvent(new Event('tufu-plan-requests'))
  }, [])
  useEffect(() => {
    load()
    supabase.from('plans').select('id, name').then(({ data }) => setPlans(Object.fromEntries((data ?? []).map((p) => [p.id, p.name]))))
    addEventListener('tufu-refresh', load)
    return () => removeEventListener('tufu-refresh', load)
  }, [load])
  const open = async (r: PlanChange, approve: boolean) => {
    setAct({ r, approve }); setNote(''); setErr(''); setQuote(null)
    const { data } = await supabase.rpc('plan_change_quote', { p_plan: r.to_plan, p_company: r.company_id })
    setQuote((data as Quote | null) ?? null)
  }
  const decide = async (e: FormEvent) => {
    e.preventDefault()
    if (!act) return
    setBusy(true)
    const { error } = await supabase.rpc('decide_plan_change', { p_id: act.r.id, p_approve: act.approve, p_note: note || null })
    setBusy(false)
    if (error) { setErr(friendlyError(error).message); return }
    setAct(null); load()
  }
  const sorted = [...rows].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'))
  const list = usePaged(sorted, null, '', { of: (r) => r.status, keys: ['pending', 'approved', 'applied', 'rejected', 'cancelled'], label: (k) => t(`plan.st.${k}`) })
  const name = (r: PlanChange) => `${plans[r.from_plan] ?? r.from_plan} → ${plans[r.to_plan] ?? r.to_plan}`
  return (
    <div className="card scroll" style={{ marginBottom: 16 }}>
      <h2>{t('plan.requests')}{rows.some((r) => r.status === 'pending') && <span className="bdg">{rows.filter((r) => r.status === 'pending').length}</span>}</h2>
      {list.tools}
      <table className="stack">
        <thead><tr><th>{t('market.company')}</th><th>{t('plan.change')}</th><th>{t('plan.when')}</th><th className="num">{t('plan.difference')}</th><th>{t('f.date')}</th><th>{t('f.status')}</th><th /></tr></thead>
        <tbody>
          {list.view.map((r) => (
            <tr key={r.id}>
              <td data-l={t('market.company')}><Link className="lnk" to={`/admin/tenants/${r.company_id}`}><b>{names[r.company_id] ?? '—'}</b></Link></td>
              <td data-l={t('plan.change')}>{name(r)}{r.note && <div className="note">{r.note}</div>}</td>
              <td data-l={t('plan.when')}>{t(`plan.${r.timing}`)}{r.status === 'approved' && r.effective_on && <div className="note">{day(r.effective_on)}</div>}</td>
              <td data-l={t('plan.difference')} className="num">{r.amount == null ? '—' : <bdi dir="ltr">{r.amount > 0 ? '+' : ''}{money(r.amount)} {r.currency}</bdi>}</td>
              <td data-l={t('f.date')}>{day(r.created_at)}</td>
              <td data-l={t('f.status')}><Chip tone={changeTone(r.status)}>{t(`plan.st.${r.status}`)}</Chip></td>
              <td>{r.status === 'pending' && <span className="acts"><button className="btn em sm" onClick={() => open(r, true)}>{t('plan.approve')}</button><button className="btn ghost sm" onClick={() => open(r, false)}>{t('req.reject')}</button></span>}</td>
            </tr>
          ))}
          {!list.view.length && <tr><td colSpan={7}>{list.none}</td></tr>}
        </tbody>
      </table>
      {list.pager}
      {act && (
        <div className="ov" onClick={(e) => e.target === e.currentTarget && setAct(null)}>
          <form className="dlg sm" onSubmit={decide}>
            <h2>{t(act.approve ? 'plan.approve' : 'req.reject')} · {names[act.r.company_id] ?? ''}</h2>
            <p><b>{name(act.r)}</b> · {t(`plan.${act.r.timing}`)}</p>
            {act.approve && quote && <p className="ann"><PlanChangeText q={quote} timing={act.r.timing} /></p>}
            {act.approve && quote && !quote.fits && <p className="errbox">{t('plan.overLimit', { v: quote.vehicles, vl: quote.vehicle_limit ?? '∞', u: quote.users, ul: quote.user_limit ?? '∞', d: quote.drivers, dl: quote.vehicle_limit ?? '∞' })}</p>}
            <label>{t('plan.adminNote')}<textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            {err && <p className="errbox" role="alert">{err}</p>}
            <div className="row"><button type="button" className="btn ghost" onClick={() => setAct(null)}>{t('common.cancel')}</button><button className={`btn ${act.approve ? 'em' : 'danger'}`} disabled={busy || (act.approve && !quote)}>{t(act.approve ? 'plan.approve' : 'req.reject')}</button></div>
          </form>
        </div>
      )}
    </div>
  )
}
