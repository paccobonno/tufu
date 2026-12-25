import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { day, money } from '../lib/i18n'
import { friendlyError } from '../lib/errors'
import { startPayment } from '../lib/payments'
import { useProfile } from '../lib/session'
import { changeTone, type PlanChange, type Quote } from '../lib/plan'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import PageHead from '../components/PageHead'
import PlanChangeText from '../components/PlanChangeText'

interface Plan { id: string; name: string; price_mad: number; price_eur: number; price_usd: number; vehicle_limit: number | null; user_limit: number | null; features: string[] }
interface Line { kind: 'plan_change' | 'credit'; from?: string; to?: string; amount: number }
interface PInv { id: string; number: string; period_start: string; period_end: string; amount: number; currency: string; status: string; due_at: string; lines?: Line[] }
interface Co { id: string; currency: string; plan_id: string; status: string; trial_ends_at: string | null; gateway: string; credit_balance?: number }

export default function Subscription() {
  const { t } = useTranslation()
  const company = useProfile().company_id
  const [co, setCo] = useState<Co | null>(null)
  const [plans, setPlans] = useState<Plan[]>([])
  const [inv, setInv] = useState<PInv[]>([])
  const [changes, setChanges] = useState<PlanChange[]>([])
  const [usage, setUsage] = useState({ vehicles: 0, users: 0 })
  const [err, setErr] = useState('')
  const [pick, setPick] = useState<Plan | null>(null)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [timing, setTiming] = useState<'now' | 'next'>('now')
  const [note, setNote] = useState('')
  const [dlgErr, setDlgErr] = useState('')
  const [busy, setBusy] = useState(false)
  // Filtre par société : un administrateur de la plateforme voit aussi les lignes des autres
  const load = useCallback(async () => {
    const [c, p, i, r, v, u] = await Promise.all([
      supabase.from('companies').select('*').eq('id', company).maybeSingle(),
      supabase.from('plans').select('*').eq('active', true).order('sort'),
      supabase.from('platform_invoices').select('*').eq('company_id', company).order('created_at', { ascending: false }),
      supabase.from('plan_changes').select('*').eq('company_id', company).order('created_at', { ascending: false }).limit(10),
      supabase.from('vehicles').select('*', { count: 'exact', head: true }).eq('company_id', company),
      supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('company_id', company).eq('active', true),
    ])
    setCo(c.data as Co | null); setPlans((p.data ?? []) as Plan[]); setInv((i.data ?? []) as PInv[]); setChanges((r.data ?? []) as PlanChange[])
    setUsage({ vehicles: v.count ?? 0, users: u.count ?? 0 })
  }, [company])
  useEffect(() => { load(); addEventListener('tufu-refresh', load); return () => removeEventListener('tufu-refresh', load) }, [load])

  if (!co) return <p className="note">{t('common.loading')}</p>
  const price = (p: Plan) => Number(co.currency === 'MAD' ? p.price_mad : co.currency === 'EUR' ? p.price_eur : p.price_usd)
  const cur = plans.find((p) => p.id === co.plan_id)
  const pname = (id?: string) => plans.find((p) => p.id === id)?.name ?? id ?? ''
  const live = changes.find((r) => r.status === 'pending' || r.status === 'approved')
  const fits = (p: Plan) => usage.vehicles <= (p.vehicle_limit ?? Infinity) && usage.users <= (p.user_limit ?? Infinity)
  const pay = async (id: string) => { setErr(''); const e = await startPayment({ platform_invoice_id: id }); if (e) setErr(e) }
  const choose = async (p: Plan) => {
    setPick(p); setQuote(null); setTiming('now'); setNote(''); setDlgErr('')
    const { data, error } = await supabase.rpc('plan_change_quote', { p_plan: p.id })
    if (error) setDlgErr(friendlyError(error).message); else setQuote(data as Quote)
  }
  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!pick) return
    setBusy(true)
    const { error } = await supabase.rpc('request_plan_change', { p_plan: pick.id, p_timing: timing, p_note: note || null })
    setBusy(false)
    if (error) { setDlgErr(friendlyError(error).message); return }
    setPick(null); load()
  }
  const cancel = async (id: string) => { setErr(''); const { error } = await supabase.rpc('cancel_plan_change', { p_id: id }); if (error) setErr(friendlyError(error).message); load() }

  return (
    <>
      <PageHead title={t('subs.title')} />
      {co.status === 'suspended' && <div className="ann">{t('subs.suspended')}</div>}
      {err && <p className="errbox" role="alert">{err}</p>}
      <div className="kpis">
        <div className="kpi hi"><b>{cur?.name ?? co.plan_id}</b><span>{cur ? `${money(price(cur))} ${co.currency} / ${t('subs.month')}` : ''}</span></div>
        <div className="kpi"><b>{usage.vehicles}/{cur?.vehicle_limit ?? '∞'}</b><span>{t('admin.vehicles')}</span></div>
        <div className="kpi"><b>{usage.users}/{cur?.user_limit ?? '∞'}</b><span>{t('admin.users')}</span></div>
        <div className="kpi"><b><Chip tone={co.status === 'active' ? 'ok' : co.status === 'trial' ? 'en_route' : 'bad'}>{t(`ts.${co.status}`)}</Chip></b><span>{co.status === 'trial' ? `${t('admin.trialEnds')} ${day(co.trial_ends_at)}` : co.gateway.toUpperCase()}</span></div>
        {Number(co.credit_balance) > 0 && <div className="kpi"><b>{money(Number(co.credit_balance))} {co.currency}</b><span>{t('plan.credit')}</span></div>}
      </div>

      {live && (
        <div className="card preq">
          <span className="ki"><Icon name="clock" size={24} /></span>
          <div><b>{pname(live.from_plan)} → {pname(live.to_plan)}</b><p className="note">{live.status === 'pending' ? t('plan.waiting', { when: t(`plan.${live.timing}`) }) : t('plan.scheduled', { date: day(live.effective_on) })}</p></div>
          <Chip tone={changeTone(live.status)}>{t(`plan.st.${live.status}`)}</Chip>
          <button className="btn ghost sm" onClick={() => cancel(live.id)}>{t('plan.cancel')}</button>
        </div>
      )}

      <div className="plans">
        {plans.map((p) => {
          const current = p.id === co.plan_id, up = !!cur && price(p) > price(cur), ok = fits(p)
          return (
            <article key={p.id} className={`mc2${current ? ' offer' : ''}`}>
              <div className="hrow"><h3>{p.name}</h3>{current && <Chip tone="ok">{t('subs.current')}</Chip>}</div>
              <p><b className="price">{money(price(p))} {co.currency}</b> / {t('subs.month')}</p>
              <ul className="feat">
                <li><Icon name="check" size={18} />{p.vehicle_limit ?? t('subs.unlimited')} {t('admin.vehicles')}</li>
                <li><Icon name="check" size={18} />{p.user_limit ?? t('subs.unlimited')} {t('admin.users')}</li>
                {p.features.map((f) => <li key={f}><Icon name="check" size={18} />{t(`feat.${f}`, { defaultValue: f })}</li>)}
              </ul>
              {!current && (
                <div className="pfoot">
                  {!ok && <small className="note">{t('plan.overLimit', { v: usage.vehicles, vl: p.vehicle_limit ?? '∞', u: usage.users, ul: p.user_limit ?? '∞' })}</small>}
                  <button className={`btn ${up ? 'em' : 'ghost'}`} disabled={!!live || !ok || co.status === 'suspended'} onClick={() => choose(p)}>{t(up ? 'plan.up' : 'plan.down', { plan: p.name })}</button>
                </div>
              )}
            </article>
          )
        })}
      </div>

      <div className="card scroll">
        <h2>{t('subs.invoices')}</h2>
        <table className="stack">
          <thead><tr><th>{t('f.invoice')}</th><th>{t('subs.period')}</th><th className="num">{t('f.amount')}</th><th>{t('f.due')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {inv.map((i) => (
              <tr key={i.id}>
                <td data-l={t('f.invoice')}><b dir="ltr">{i.number}</b>{i.lines?.map((l, n) => <div key={n} className="note">{l.kind === 'credit' ? t('plan.credit') : `${pname(l.from)} → ${pname(l.to)}`} : <bdi dir="ltr">{l.amount > 0 ? '+' : ''}{money(l.amount)} {i.currency}</bdi></div>)}</td><td data-l={t('subs.period')}>{day(i.period_start)} → {day(i.period_end)}</td>
                <td data-l={t('f.amount')} className="num">{money(i.amount)} {i.currency}</td><td data-l={t('f.due')}>{day(i.due_at)}</td>
                <td data-l={t('f.status')}><Chip tone={i.status === 'paid' ? 'ok' : i.status === 'failed' ? 'bad' : 'warn'}>{t(`pay.${i.status}`)}</Chip></td>
                <td>{(i.status === 'open' || i.status === 'failed') && <span className="acts"><button className="btn em sm" onClick={() => pay(i.id)}>{t('pay.payNow')}</button></span>}</td>
              </tr>
            ))}
            {!inv.length && <tr><td colSpan={6}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>

      {changes.some((r) => r !== live) && (
        <div className="card scroll" style={{ marginTop: 16 }}>
          <h2>{t('plan.history')}</h2>
          <table className="stack">
            <thead><tr><th>{t('plan.change')}</th><th>{t('f.date')}</th><th>{t('plan.when')}</th><th className="num">{t('plan.difference')}</th><th>{t('f.status')}</th></tr></thead>
            <tbody>{changes.filter((r) => r !== live).map((r) => (
              <tr key={r.id}><td data-l={t('plan.change')}><b>{pname(r.from_plan)} → {pname(r.to_plan)}</b>{r.admin_note && <div className="note">{r.admin_note}</div>}</td><td data-l={t('f.date')}>{day(r.created_at)}</td><td data-l={t('plan.when')}>{t(`plan.${r.timing}`)}</td>
                <td data-l={t('plan.difference')} className="num">{r.amount == null ? '—' : <bdi dir="ltr">{r.amount > 0 ? '+' : ''}{money(r.amount)} {r.currency}</bdi>}</td><td data-l={t('f.status')}><Chip tone={changeTone(r.status)}>{t(`plan.st.${r.status}`)}</Chip></td></tr>
            ))}</tbody>
          </table>
        </div>
      )}

      {pick && (
        <div className="ov" onClick={(e) => e.target === e.currentTarget && setPick(null)}>
          <form className="dlg sm" onSubmit={send}>
            <h2>{cur?.name} → {pick.name}</h2>
            <p>{money(price(pick))} {co.currency} / {t('subs.month')}</p>
            <div className="choice" role="radiogroup" aria-label={t('plan.when')}>
              {(['now', 'next'] as const).map((k) => (
                <label key={k} className={timing === k ? 'on' : ''}><input type="radio" name="timing" checked={timing === k} onChange={() => setTiming(k)} />
                  <span><b>{t(`plan.${k}`)}</b><small>{quote ? <PlanChangeText q={quote} timing={k} /> : t('common.loading')}</small></span></label>
              ))}
            </div>
            <label>{t('plan.note')}<textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <p className="note">{t('plan.needsApproval')}</p>
            {dlgErr && <p className="errbox" role="alert">{dlgErr}</p>}
            <div className="row"><button type="button" className="btn ghost" onClick={() => setPick(null)}>{t('common.cancel')}</button><button className="btn em" disabled={busy || !quote}>{t('plan.send')}</button></div>
          </form>
        </div>
      )}
    </>
  )
}
