import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { money } from '../../lib/i18n'
import PageHead from '../../components/PageHead'

interface M { tenants: number; active: number; trial: number; past_due: number; suspended: number; vehicles: number; mrr: Record<string, number>; failed_payments: number; open_tickets: number; marketplace_gmv: number; marketplace_commission: number; commission_pct: number }

export default function Overview() {
  const { t } = useTranslation()
  const [m, setM] = useState<M | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { supabase.rpc('platform_metrics').then(({ data, error }) => (error ? setErr(error.message) : setM(data as M))) }, [])
  if (err) return <p className="err">{err}</p>
  if (!m) return <p className="note">{t('common.loading')}</p>
  return (
    <>
      <PageHead title={t('admin.overview')} />
      <div className="kpis">
        {Object.entries(m.mrr).map(([c, v]) => <div key={c} className="kpi hi"><b>{money(v)} {c}</b><span>{t('admin.mrr')}</span></div>)}
        <div className="kpi"><b>{m.active}/{m.tenants}</b><span>{t('admin.active')}</span></div>
        <div className="kpi"><b>{m.trial}</b><span>{t('admin.trial')}</span></div>
        <div className={`kpi${m.past_due ? ' al' : ''}`}><b>{m.past_due}</b><span>{t('admin.pastDue')}</span></div>
        <div className="kpi"><b>{m.suspended}</b><span>{t('admin.suspended')}</span></div>
        <div className="kpi"><b>{m.vehicles}</b><span>{t('admin.vehicles')}</span></div>
        <div className={`kpi${m.failed_payments ? ' al' : ''}`}><b>{m.failed_payments}</b><span>{t('admin.failed')}</span></div>
        <div className="kpi"><b>{m.open_tickets}</b><span>{t('admin.tickets')}</span></div>
        <div className="kpi"><b>{money(m.marketplace_gmv)}</b><span>{t('admin.gmv')}</span></div>
        <div className="kpi"><b>{money(m.marketplace_commission)}</b><span>{t('admin.commission')} ({m.commission_pct} %)</span></div>
      </div>
    </>
  )
}
