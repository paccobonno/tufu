import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { day, money } from '../lib/i18n'
import { startPayment } from '../lib/payments'
import Chip from '../components/Chip'
import PageHead from '../components/PageHead'

interface Plan { id: string; name: string; price_mad: number; price_eur: number; price_usd: number; vehicle_limit: number | null; user_limit: number | null; features: string[] }
interface PInv { id: string; number: string; period_start: string; period_end: string; amount: number; currency: string; status: string; due_at: string }
interface Co { id: string; currency: string; plan_id: string; status: string; trial_ends_at: string | null; gateway: string }

export default function Subscription() {
  const { t } = useTranslation()
  const [co, setCo] = useState<Co | null>(null)
  const [plans, setPlans] = useState<Plan[]>([])
  const [inv, setInv] = useState<PInv[]>([])
  const [usage, setUsage] = useState({ vehicles: 0, users: 0 })
  const [err, setErr] = useState('')
  useEffect(() => {
    (async () => {
      const { data: c } = await supabase.from('companies').select('id, currency, plan_id, status, trial_ends_at, gateway').maybeSingle()
      setCo(c as Co | null)
      setPlans(((await supabase.from('plans').select('*').eq('active', true).order('sort')).data ?? []) as Plan[])
      setInv(((await supabase.from('platform_invoices').select('*').order('period_start', { ascending: false })).data ?? []) as PInv[])
      const v = await supabase.from('vehicles').select('*', { count: 'exact', head: true })
      const u = await supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('active', true)
      setUsage({ vehicles: v.count ?? 0, users: u.count ?? 0 })
    })()
  }, [])
  if (!co) return <p className="note">{t('common.loading')}</p>
  const price = (p: Plan) => (co.currency === 'MAD' ? p.price_mad : co.currency === 'EUR' ? p.price_eur : p.price_usd)
  const cur = plans.find((p) => p.id === co.plan_id)
  const pay = async (id: string) => { setErr(''); const e = await startPayment({ platform_invoice_id: id }); if (e) setErr(e) }
  return (
    <>
      <PageHead title={t('subs.title')} />
      {co.status === 'suspended' && <div className="ann">{t('subs.suspended')}</div>}
      <div className="kpis">
        <div className="kpi hi"><b>{cur?.name ?? co.plan_id}</b><span>{cur ? `${money(price(cur))} ${co.currency} / ${t('subs.month')}` : ''}</span></div>
        <div className="kpi"><b>{usage.vehicles}/{cur?.vehicle_limit ?? '∞'}</b><span>{t('admin.vehicles')}</span></div>
        <div className="kpi"><b>{usage.users}/{cur?.user_limit ?? '∞'}</b><span>{t('admin.users')}</span></div>
        <div className="kpi"><b><Chip tone={co.status === 'active' ? 'ok' : co.status === 'trial' ? 'en_route' : 'bad'}>{t(`ts.${co.status}`)}</Chip></b><span>{co.status === 'trial' ? `${t('admin.trialEnds')} ${day(co.trial_ends_at)}` : co.gateway.toUpperCase()}</span></div>
      </div>
      <div className="mgrid" style={{ marginBottom: 16 }}>
        {plans.map((p) => (
          <article key={p.id} className={`mc2${p.id === co.plan_id ? ' offer' : ''}`}>
            <h3>{p.name}</h3><p><b>{money(price(p))} {co.currency}</b> / {t('subs.month')}</p>
            <p className="note">{p.vehicle_limit ?? t('subs.unlimited')} {t('admin.vehicles')} · {p.user_limit ?? t('subs.unlimited')} {t('admin.users')}</p>
            {p.id === co.plan_id && <Chip tone="ok">{t('subs.current')}</Chip>}
          </article>
        ))}
      </div>
      <div className="card scroll">
        <h2>{t('subs.invoices')}</h2>
        {err && <p className="err">{err}</p>}
        <table className="stack">
          <thead><tr><th>{t('f.invoice')}</th><th>{t('subs.period')}</th><th className="num">{t('f.amount')}</th><th>{t('f.due')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {inv.map((i) => (
              <tr key={i.id}>
                <td data-l={t('f.invoice')}><b dir="ltr">{i.number}</b></td><td data-l={t('subs.period')}>{day(i.period_start)} → {day(i.period_end)}</td>
                <td data-l={t('f.amount')} className="num">{money(i.amount)} {i.currency}</td><td data-l={t('f.due')}>{day(i.due_at)}</td>
                <td data-l={t('f.status')}><Chip tone={i.status === 'paid' ? 'ok' : i.status === 'failed' ? 'bad' : 'warn'}>{t(`pay.${i.status}`)}</Chip></td>
                <td>{(i.status === 'open' || i.status === 'failed') && <button className="btn em sm" onClick={() => pay(i.id)}>{t('pay.payNow')}</button>}</td>
              </tr>
            ))}
            {!inv.length && <tr><td colSpan={6}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
