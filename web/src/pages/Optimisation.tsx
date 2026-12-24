import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/data'
import { daysUntil, money } from '../lib/i18n'
import { useSettings } from '../lib/settings'
import { fuelStats } from '../lib/fuel'
import type { FuelVoucher, Invoice, Mission, Vehicle } from '../lib/types'
import Icon from '../components/Icon'
import PageHead from '../components/PageHead'
import { paperDates } from '../lib/entities'

interface Insight { icon: string; tone: string; title: string; body?: string; gain?: number; to: string }

/** Suggestions calculées à partir des données de la société (côté navigateur). */
export default function Optimisation() {
  const { t } = useTranslation()
  const nav = useNavigate()
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const missions = useTable<Mission>('missions', '*', 'planned_at').rows
  const vouchers = useTable<FuelVoucher>('fuel_vouchers', '*', 'filled_at').rows
  const invoices = useTable<Invoice>('invoices', '*', 'issued_at').rows
  const { settings } = useSettings()
  const [requests, setRequests] = useState<{ origin: string }[]>([])
  useEffect(() => {
    supabase.from('freight_posts').select('origin').eq('type', 'request').eq('status', 'open').then(({ data }) => setRequests(data ?? []))
  }, [])

  const I: Insight[] = []
  const norm = (s: string) => s.trim().toLowerCase()
  missions.filter((m) => m.status === 'en_route' && m.vehicle_id).forEach((m) => {
    const hasNext = missions.some((x) => x.vehicle_id === m.vehicle_id && x.status === 'planned' && norm(x.origin) === norm(m.destination))
    if (hasNext) return
    const n = requests.filter((r) => norm(r.origin) === norm(m.destination)).length
    const plate = vehicles.find((v) => v.id === m.vehicle_id)?.plate ?? ''
    I.push({ icon: 'missions', tone: 'em', title: t('optim.empty', { v: plate, c: m.destination }), body: t('optim.emptyBody', { n }), to: '/market' })
  })
  vehicles.forEach((v) => {
    const s = fuelStats(vouchers, v, settings)
    if (s.over != null && s.over > (settings?.overconsumption_pct ?? 12)) {
      const dh = Math.round(s.excessL * Number(settings?.fuel_price ?? 0))
      I.push({ icon: 'fuel', tone: 'red', title: t('optim.fuel', { v: v.plate, p: Math.round(s.over) }), body: t('optim.fuelBody', { l: Math.round(s.excessL), d: money(dh) }), gain: dh, to: `/fleet/${v.id}` })
    }
  })
  const late = invoices.filter((i) => i.status === 'overdue')
  if (late.length) I.push({ icon: 'billing', tone: 'pk', title: t('optim.late', { count: late.length, n: late.length }), body: `${money(late.reduce((s, i) => s + Number(i.amount_ttc), 0))} DH`, to: '/billing' })
  const docs = vehicles.filter((v) => paperDates(v as unknown as Record<string, unknown>).some((d) => { const n = daysUntil(d); return n != null && n <= (settings?.alert_days ?? 30) })).length
  if (docs) I.push({ icon: 'bell', tone: 'pk', title: t('optim.docs', { n: docs }), to: '/fleet' })
  const gain = I.reduce((s, x) => s + (x.gain ?? 0), 0)

  return (
    <>
      <PageHead title={t('optim.title')} />
      <div className="kpis"><div className="kpi hi"><b>{money(gain)}</b><span>{t('optim.gain')}</span></div></div>
      <div className="ogrid">
        {I.map((x, i) => (
          <article key={i} className="card oc">
            <div className={`oi ${x.tone}`}><Icon name={x.icon} /></div>
            <div><h3>{x.title}</h3>{x.body && <p>{x.body}</p>}</div>
            <button className="btn ghost sm" onClick={() => nav(x.to)}>{t('optim.open')}</button>
          </article>
        ))}
        {!I.length && <p>{t('optim.none')}</p>}
      </div>
    </>
  )
}
