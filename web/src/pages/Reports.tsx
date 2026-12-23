import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { locale, money } from '../lib/i18n'
import type { FuelVoucher, Mission, Vehicle } from '../lib/types'
import PageHead from '../components/PageHead'

export default function Reports() {
  const { t } = useTranslation()
  const missions = useTable<Mission>('missions', '*', 'planned_at').rows.filter((m) => m.status === 'delivered')
  const fuel = useTable<FuelVoucher>('fuel_vouchers', '*', 'filled_at').rows
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows

  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); return d })
  const byMonth = months.map((d) => {
    const key = d.toISOString().slice(0, 7)
    return { label: d.toLocaleDateString(locale(), { month: 'short' }), value: missions.filter((m) => (m.delivered_at ?? m.planned_at).startsWith(key)).reduce((s, m) => s + Number(m.price), 0) }
  })
  const maxM = Math.max(1, ...byMonth.map((x) => x.value))

  // Marge simple = CA des missions − gasoil − sous-traitance
  const margins = vehicles.map((v) => {
    const rev = missions.filter((m) => m.vehicle_id === v.id).reduce((s, m) => s + Number(m.price), 0)
    const cost = fuel.filter((f) => f.vehicle_id === v.id).reduce((s, f) => s + f.liters * f.price_per_liter, 0)
      + missions.filter((m) => m.vehicle_id === v.id).reduce((s, m) => s + Number(m.subcontract_amount ?? 0), 0)
    return { v, pct: rev > 0 ? Math.round(((rev - cost) / rev) * 100) : null }
  }).filter((x) => x.pct != null).sort((a, b) => b.pct! - a.pct!)

  return (
    <>
      <PageHead title={t('nav.reports')} />
      <div className="g2">
        <div className="card"><h2>{t('reports.revenue')}</h2>
          <div className="bars">{byMonth.map((m) => <div className="bar" key={m.label}><span>{m.label}</span><i style={{ width: `${(m.value / maxM) * 100}%` }} /><em>{money(m.value)}</em></div>)}</div>
        </div>
        <div className="card"><h2>{t('reports.margin')}</h2>
          <div className="bars">{margins.map(({ v, pct }) => <div className={`bar${pct! < 20 ? ' lo' : ''}`} key={v.id}><span><bdi dir="ltr">{v.plate}</bdi></span><i style={{ width: `${Math.max(0, pct!)}%` }} /><em>{pct} %</em></div>)}</div>
          {!margins.length && <p className="note">{t('common.empty')}</p>}
        </div>
      </div>
    </>
  )
}
