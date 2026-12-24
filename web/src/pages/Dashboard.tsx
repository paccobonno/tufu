import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { daysUntil, money } from '../lib/i18n'
import { useLivePositions } from '../lib/useLivePositions'
import type { Driver, Invoice, Mission, Vehicle } from '../lib/types'
import { useProfile } from '../lib/session'
import { useSettings } from '../lib/settings'
import { useEffect } from 'react'
import { supabase } from '../lib/supabase'
import LiveMap from '../components/LiveMap'
import LiveList from '../components/LiveList'
import PageHead from '../components/PageHead'
import NpsCard from '../components/NpsCard'
import { paperDates } from '../lib/entities'

export default function Dashboard() {
  const { t } = useTranslation()
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const drivers = useTable<Driver>('drivers', '*', 'full_name').rows
  const missions = useTable<Mission>('missions', '*, clients(name)', 'planned_at').rows
  const invoices = useTable<Invoice>('invoices', '*', 'issued_at').rows  // vide pour un opérateur (RLS)
  const me = useProfile()
  const { settings } = useSettings()
  const alertDays = settings?.alert_days ?? 30
  const positions = useLivePositions()
  const [sel, setSel] = useState<string | null>(null)
  const [ann, setAnn] = useState<{ title: string; body: string } | null>(null)
  useEffect(() => { supabase.from('announcements').select('title, body').order('created_at', { ascending: false }).limit(1).maybeSingle().then(({ data }) => setAnn(data)) }, [])

  const month = new Date().toISOString().slice(0, 7)
  const revenue = invoices.filter((i) => i.issued_at.startsWith(month) && i.status !== 'cancelled').reduce((s, i) => s + Number(i.amount_ht), 0)
  const alerts = vehicles.filter((v) => paperDates(v as unknown as Record<string, unknown>).some((d) => { const n = daysUntil(d); return n != null && n <= alertDays })).length

  return (
    <>
      <PageHead title={t('nav.dashboard')} />
      {ann && <div className="ann"><b>{ann.title}</b> · {ann.body}</div>}
      <NpsCard />
      <div className="kpis">
        <div className="kpi hi"><b>{missions.filter((m) => m.status === 'en_route').length}</b><span>{t('kpi.active')}</span></div>
        {me.role === 'owner' && <div className="kpi"><b>{money(revenue)}</b><span>{t('kpi.revenue')}</span></div>}
        <div className="kpi"><b>{vehicles.filter((v) => v.status === 'available').length}/{vehicles.length}</b><span>{t('kpi.available')}</span></div>
        <div className="kpi al"><b>{alerts}</b><span>{t('kpi.alerts')}</span></div>
      </div>
      <div className="g2">
        <LiveMap vehicles={vehicles} positions={positions} missions={missions} selected={sel} onSelect={setSel} height={460} />
        <LiveList vehicles={vehicles} drivers={drivers} missions={missions} positions={positions} selected={sel} onSelect={setSel} />
      </div>
    </>
  )
}
