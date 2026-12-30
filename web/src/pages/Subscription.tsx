import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { day, money } from '../lib/i18n'
import { friendlyError } from '../lib/errors'
import { usePaged } from '../lib/paged'
import { billFilter, billParts, billState, billTone, cash, feeFilter, feeState, isManual, tufuBank, unpaid, type Bank, type Bill, type Fee, type Method, type NextBill, type Payment } from '../lib/bills'
import { useProfile } from '../lib/session'
import { changeTone, type PlanChange, type Quote } from '../lib/plan'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import PageHead from '../components/PageHead'
import PayDialog from '../components/PayDialog'
import PayMethods, { type CardAccess } from '../components/PayMethods'
import PlanChangeText from '../components/PlanChangeText'

interface Plan { id: string; name: string; price_mad: number; price_eur: number; price_usd: number; vehicle_limit: number | null; user_limit: number | null; features: string[]; active?: boolean }
interface Co { id: string; currency: string; plan_id: string; status: string; trial_ends_at: string | null; gateway: string; credit_balance?: number; name: string; pay_method?: Method | null; autopay?: boolean }
const TABS = ['offer', 'bills', 'fees', 'pay'] as const

export default function Subscription() {
  const { t } = useTranslation()
  const company = useProfile().company_id
  const [co, setCo] = useState<Co | null>(null)
  const [plans, setPlans] = useState<Plan[]>([])
  const [inv, setInv] = useState<Bill[]>([])
  const [fees, setFees] = useState<Fee[]>([])
  const [pays, setPays] = useState<Payment[]>([])
  const [next, setNext] = useState<NextBill | null>(null)
  const [bank, setBank] = useState<Bank | null>(null)
  const [access, setAccess] = useState<CardAccess | null>(null)
  const [paying, setPaying] = useState<Bill | null>(null)
  const [msg, setMsg] = useState('')
  const [q, setQ] = useSearchParams()
  const tab = TABS.find((k) => k === q.get('tab')) ?? 'offer'
  const [changes, setChanges] = useState<PlanChange[]>([])
  const [usage, setUsage] = useState({ vehicles: 0, users: 0, drivers: 0 })
  const [err, setErr] = useState('')
  const [pick, setPick] = useState<Plan | null>(null)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [timing, setTiming] = useState<'now' | 'next'>('now')
  const [note, setNote] = useState('')
  const [dlgErr, setDlgErr] = useState('')
  const [busy, setBusy] = useState(false)
  // Filtre par société : un administrateur de la plateforme voit aussi les lignes des autres
  const load = useCallback(async () => {
    const [c, p, i, r, v, u, f, y, n, dr] = await Promise.all([
      supabase.from('companies').select('*').eq('id', company).maybeSingle(),
      supabase.from('plans').select('*').order('sort'),
      supabase.from('platform_invoices').select('*').eq('company_id', company).order('created_at', { ascending: false }),
      supabase.from('plan_changes').select('*').eq('company_id', company).order('created_at', { ascending: false }).limit(10),
      supabase.from('vehicles').select('*', { count: 'exact', head: true }).eq('company_id', company),
      supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('company_id', company).eq('active', true).neq('role', 'driver'),
      supabase.from('platform_fees').select('*').eq('company_id', company).order('created_at', { ascending: false }),
      supabase.from('payments').select('*').eq('company_id', company).eq('purpose', 'subscription').order('created_at', { ascending: false }).limit(200),
      supabase.rpc('my_next_bill'),
      supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('company_id', company).eq('active', true).eq('role', 'driver'),
    ])
    setCo(c.data as Co | null); setPlans((p.data ?? []) as Plan[]); setInv((i.data ?? []) as Bill[]); setFees((f.data ?? []) as Fee[]); setPays((y.data ?? []) as Payment[]); setNext((n.data as NextBill | null) ?? null); setChanges((r.data ?? []) as PlanChange[])
    setUsage({ vehicles: v.count ?? 0, users: u.count ?? 0, drivers: dr.count ?? 0 })
  }, [company])
  useEffect(() => {
    tufuBank().then(setBank)
    supabase.functions.invoke('payment-methods', { method: 'GET' }).then(({ data, error }) => { if (!error && !data?.error) setAccess(data as CardAccess) })
  }, [])
  useEffect(() => {
    // Relu au retour sur l'onglet : une offre retirée ou remise en vente apparaît sans recharger la page
    const back = () => { if (!document.hidden) load() }
    load(); addEventListener('tufu-refresh', load); document.addEventListener('visibilitychange', back)
    return () => { removeEventListener('tufu-refresh', load); document.removeEventListener('visibilitychange', back) }
  }, [load])

  const bl = usePaged(inv, null, '', billFilter(t)), fl = usePaged(fees, null, '', feeFilter(t, (f) => inv.find((b) => b.id === f.invoice_id)))
  if (!co) return <p className="note">{t('common.loading')}</p>
  const price = (p: Plan) => Number(co.currency === 'MAD' ? p.price_mad : co.currency === 'EUR' ? p.price_eur : p.price_usd)
  const cur = plans.find((p) => p.id === co.plan_id)
  const pname = (id?: string) => plans.find((p) => p.id === id)?.name ?? id ?? ''
  const live = changes.find((r) => r.status === 'pending' || r.status === 'approved')
  const fits = (p: Plan) => Math.max(usage.vehicles, usage.drivers) <= (p.vehicle_limit ?? Infinity) && usage.users <= (p.user_limit ?? Infinity)
  const waiting = (id: string) => pays.some((x) => x.platform_invoice_id === id && x.status === 'pending' && isManual(x.provider))
  const pdf = async (b: Bill) => {
    setErr('')
    try { const { downloadBillPdf } = await import('../lib/billPdf'); await downloadBillPdf(b, { company: co.name, plan: (id) => pname(id) }) } catch { setErr(t('err.generic')) }
  }
  const actions = (b: Bill) => (
    <span className="acts">
      {unpaid(b) && (waiting(b.id) ? <Chip tone="warn">{t('bill.waiting')}</Chip> : <button className="btn em sm" onClick={() => setPaying(b)}>{t('pay.payNow')}</button>)}
      <button className="btn ghost sm" aria-label={`${t('pdf.download')} ${b.number}`} onClick={() => pdf(b)}><Icon name="docs" size={16} />PDF</button>
    </span>
  )
  const due = inv.filter(unpaid)
  const total = (l: Fee[]) => { const by: Record<string, number> = {}; for (const f of l) by[f.currency] = (by[f.currency] ?? 0) + Number(f.amount); return Object.entries(by).map(([c, n]) => cash(n, c)).join(' + ') || cash(0, co.currency) }
  const billOf = (f: Fee) => inv.find((b) => b.id === f.invoice_id)
  const active = fees.filter((f) => !f.waived_at)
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
        <div className="kpi"><b>{usage.drivers}/{cur?.vehicle_limit ?? '∞'}</b><span>{t('plans.drivers')}</span></div>
        <div className="kpi"><b>{usage.users}/{cur?.user_limit ?? '∞'}</b><span>{t('plans.office')}</span></div>
        <div className="kpi"><b><Chip tone={co.status === 'active' ? 'ok' : co.status === 'trial' ? 'en_route' : 'bad'}>{t(`ts.${co.status}`)}</Chip></b><span>{co.status === 'trial' ? `${t('admin.trialEnds')} ${day(co.trial_ends_at)}` : co.gateway.toUpperCase()}</span></div>
        {Number(co.credit_balance) > 0 && <div className="kpi"><b>{money(Number(co.credit_balance))} {co.currency}</b><span>{t('plan.credit')}</span></div>}
      </div>

      <div className="card nowb">
        {due.length ? due.map((b) => { const x = billParts(b); return (
          <div key={b.id} className="nowr">
            <div className="hrow"><h2>{t('bill.ongoing')} <bdi dir="ltr" className="note">{b.number}</bdi></h2><Chip tone={billTone(b)}>{t(billState(b))}</Chip></div>
            <dl>
              {x.plan !== 0 && <div><dt>{t('pay.subscription')}</dt><dd>{cash(x.plan, b.currency)}</dd></div>}
              <div><dt>{t('bill.fees')}</dt><dd>{cash(x.fees, b.currency)}</dd></div>
              {x.credit !== 0 && <div><dt>{t('plan.credit')}</dt><dd><bdi dir="ltr">{cash(x.credit, b.currency)}</bdi></dd></div>}
              <div className="tot"><dt>{t('bill.total')}</dt><dd>{cash(Number(b.amount), b.currency)}</dd></div>
            </dl>
            <div className="hrow"><span className="note">{t('f.due')} : {day(b.due_at)}</span>{actions(b)}</div>
          </div>) }) : <p className="okl"><Icon name="check" size={20} />{t('bill.allPaid')}</p>}
        {next && <div className="nowr nx">
          <h2>{t('bill.next')} <span className="note">{day(next.date)}</span></h2>
          <dl>
            <div><dt>{t('pay.subscription')}</dt><dd>{cash(Number(next.subscription), next.currency)}</dd></div>
            <div><dt>{t('bill.fees')}{next.count > 0 && ` (${next.count})`}</dt><dd>{cash(Number(next.fees), next.currency)}</dd></div>
            {Number(next.credit) > 0 && <div><dt>{t('plan.credit')}</dt><dd><bdi dir="ltr">{cash(-Number(next.credit), next.currency)}</bdi></dd></div>}
            <div className="tot"><dt>{t('bill.soFar')}</dt><dd>{cash(Number(next.total), next.currency)}</dd></div>
          </dl>
        </div>}
      </div>
      {msg && <p className="note" role="status">{msg}</p>}

      <div className="tabs" role="tablist">
        {TABS.map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setMsg(''); setQ(k === 'offer' ? {} : { tab: k }, { replace: true }) }}>{t(`bill.tab.${k}`)}{k === 'bills' && due.length > 0 && <span className="bdg">{due.length}</span>}</button>)}
      </div>

      {tab === 'offer' && <>
      {live && (
        <div className="card preq">
          <span className="ki"><Icon name="clock" size={24} /></span>
          <div><b>{pname(live.from_plan)} → {pname(live.to_plan)}</b><p className="note">{live.status === 'pending' ? t('plan.waiting', { when: t(`plan.${live.timing}`) }) : t('plan.scheduled', { date: day(live.effective_on) })}</p></div>
          <Chip tone={changeTone(live.status)}>{t(`plan.st.${live.status}`)}</Chip>
          <button className="btn ghost sm" onClick={() => cancel(live.id)}>{t('plan.cancel')}</button>
        </div>
      )}

      <div className="plans">
        {plans.filter((p) => p.active !== false || p.id === co.plan_id).map((p) => {
          const current = p.id === co.plan_id, up = !!cur && price(p) > price(cur), ok = fits(p)
          return (
            <article key={p.id} className={`mc2${current ? ' offer' : ''}`}>
              <div className="hrow"><h3>{p.name}</h3>{current && <Chip tone="ok">{t('subs.current')}</Chip>}</div>
              {current && p.active === false && <p className="note">{t('plans.legacy')}</p>}
              <p><b className="price">{money(price(p))} {co.currency}</b> / {t('subs.month')}</p>
              <ul className="feat">
                <li><Icon name="check" size={18} />{p.vehicle_limit ?? t('subs.unlimited')} {t('admin.vehicles')}</li>
                <li><Icon name="check" size={18} />{p.vehicle_limit ?? t('subs.unlimited')} {t('plans.drivers')}</li>
                <li><Icon name="check" size={18} />{p.user_limit ?? t('subs.unlimited')} {t('plans.office')}</li>
                {p.features.map((f) => <li key={f}><Icon name="check" size={18} />{t(`feat.${f}`, { defaultValue: f })}</li>)}
              </ul>
              {!current && (
                <div className="pfoot">
                  {!ok && <small className="note">{t('plan.overLimit', { v: usage.vehicles, vl: p.vehicle_limit ?? '∞', u: usage.users, ul: p.user_limit ?? '∞', d: usage.drivers, dl: p.vehicle_limit ?? '∞' })}</small>}
                  <button className={`btn ${up ? 'em' : 'ghost'}`} disabled={!!live || !ok || co.status === 'suspended'} onClick={() => choose(p)}>{t(up ? 'plan.up' : 'plan.down', { plan: p.name })}</button>
                </div>
              )}
            </article>
          )
        })}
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

      </>}

      {tab === 'bills' && <div className="card scroll">
        <h2>{t('bill.tab.bills')}</h2>
        {bl.tools}
        <table className="stack">
          <thead><tr><th>{t('f.invoice')}</th><th>{t('subs.period')}</th><th className="num">{t('pay.subscription')}</th><th className="num">{t('bill.fees')}</th><th className="num">{t('bill.total')}</th><th>{t('f.due')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {bl.view.map((b) => { const x = billParts(b); return (
              <tr key={b.id}>
                <td data-l={t('f.invoice')}><b dir="ltr">{b.number}</b>{(b.lines ?? []).filter((l) => l.kind === 'plan_change' || l.kind === 'credit').map((l, n) => <div key={n} className="note">{l.kind === 'credit' ? t('plan.credit') : `${pname(l.from)} → ${pname(l.to)}`} : <bdi dir="ltr">{l.amount > 0 ? '+' : ''}{cash(Number(l.amount), b.currency)}</bdi></div>)}</td>
                <td data-l={t('subs.period')}>{day(b.period_start)} → {day(b.period_end)}</td>
                <td data-l={t('pay.subscription')} className="num">{cash(x.plan, b.currency)}</td><td data-l={t('bill.fees')} className="num">{cash(x.fees, b.currency)}</td>
                <td data-l={t('bill.total')} className="num"><b>{cash(Number(b.amount), b.currency)}</b></td>
                <td data-l={t('f.due')}>{day(b.due_at)}</td><td data-l={t('f.status')}><Chip tone={billTone(b)}>{t(billState(b))}</Chip></td><td>{actions(b)}</td>
              </tr>) })}
            {!bl.view.length && <tr><td colSpan={8}>{inv.length ? bl.none : t('bill.noBill')}</td></tr>}
          </tbody>
        </table>
        {bl.pager}
      </div>}

      {tab === 'fees' && <>
        <div className="kpis">
          <div className="kpi"><b>{total(active.filter((f) => !f.invoice_id))}</b><span>{t('bill.fee.next')}</span></div>
          <div className="kpi"><b>{total(active.filter((f) => f.invoice_id && billOf(f)?.status !== 'paid'))}</b><span>{t('bill.toPay')}</span></div>
          <div className="kpi"><b>{total(active.filter((f) => billOf(f)?.status === 'paid'))}</b><span>{t('pay.paid')}</span></div>
        </div>
        <div className="card scroll">
          <h2>{t('bill.tab.fees')}</h2><p className="note">{t('bill.feesHelp')}</p>
          {fl.tools}
          <table className="stack">
            <thead><tr><th>{t('f.date')}</th><th>{t('bill.route')}</th><th>{t('bill.with')}</th><th className="num">{t('bill.dealPrice')}</th><th className="num">%</th><th className="num">{t('bill.fee')}</th><th>{t('f.invoice')}</th><th>{t('f.status')}</th></tr></thead>
            <tbody>
              {fl.view.map((f) => { const b = billOf(f), [tone, key] = feeState(f, b); return (
                <tr key={f.id}>
                  <td data-l={t('f.date')}>{day(f.created_at)}</td><td data-l={t('bill.route')}><b>{f.origin} → {f.destination}</b><div className="note">{t(`bill.side.${f.side}`)}</div></td><td data-l={t('bill.with')}>{f.counterpart}</td>
                  <td data-l={t('bill.dealPrice')} className="num">{cash(Number(f.base), f.currency)}</td><td data-l="%" className="num">{Number(f.pct)}</td><td data-l={t('bill.fee')} className="num"><b>{cash(Number(f.amount), f.currency)}</b></td>
                  <td data-l={t('f.invoice')}>{b ? <button className="lnk" onClick={() => pdf(b)}><bdi dir="ltr">{b.number}</bdi></button> : '—'}</td><td data-l={t('f.status')}><Chip tone={tone}>{t(key)}</Chip>{f.waive_reason && <div className="note">{f.waive_reason}</div>}</td>
                </tr>) })}
              {!fl.view.length && <tr><td colSpan={8}>{fees.length ? fl.none : t('bill.noFee')}</td></tr>}
            </tbody>
          </table>
          {fl.pager}
        </div>
      </>}

      {tab === 'pay' && <PayMethods company={co.id} method={co.pay_method ?? null} autopay={!!co.autopay} access={access} bank={bank} payments={pays} bills={inv} reload={load} />}

      {paying && <PayDialog bill={paying} card={!!access?.card} bank={bank} preferred={co.pay_method ?? null} onClose={() => setPaying(null)} onDone={() => { setPaying(null); setMsg(t('bill.declared')); load() }} />}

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
