import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { money } from '../lib/i18n'
import type { FuelVoucher, Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import { normFor, useSettings } from '../lib/settings'
import PageHead from '../components/PageHead'

/** Consommation par véhicule = litres entre deux pleins / km parcourus entre ces pleins. */
export default function Fuel() {
  const { t } = useTranslation()
  const vouchers = useTable<FuelVoucher>('fuel_vouchers', '*', 'filled_at').rows
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const { settings } = useSettings()
  const threshold = (settings?.overconsumption_pct ?? 12) / 100
  const stats = vehicles.map((v) => {
    const list = vouchers.filter((f) => f.vehicle_id === v.id && f.odometer_km != null).sort((a, b) => a.odometer_km! - b.odometer_km!)
    const liters = list.slice(1).reduce((s, f) => s + Number(f.liters), 0)
    const km = list.length > 1 ? list[list.length - 1].odometer_km! - list[0].odometer_km! : 0
    const amount = vouchers.filter((f) => f.vehicle_id === v.id).reduce((s, f) => s + f.liters * f.price_per_liter, 0)
    const cons = km > 0 ? (liters / km) * 100 : null
    return { v, liters, km, amount, cons }
  })
  return (
    <>
      <PageHead title={t('nav.fuel')} sub={settings ? `${t('s.fuel_price')} : ${settings.fuel_price}` : undefined} />
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.vehicle')}</th><th className="num">{t('f.liters')}</th><th className="num">{t('f.amount')}</th><th className="num">km</th><th className="num">{t('f.consumption')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {stats.map(({ v, liters, km, amount, cons }) => {
              const norm = v.fuel_norm_l100 ?? (settings ? normFor(settings, v.kind) : null)
              const over = cons != null && norm ? cons / norm - 1 : 0
              return (
                <tr key={v.id}>
                  <td data-l={t('f.vehicle')}><b><bdi dir="ltr">{v.plate}</bdi></b></td><td data-l={t('f.liters')} className="num">{money(liters)}</td>
                  <td data-l={t('f.amount')} className="num">{money(amount)}</td><td data-l="km" className="num">{money(km)}</td>
                  <td data-l={t('f.consumption')} className="num">{cons != null ? cons.toFixed(1) : '—'}</td>
                  <td data-l={t('f.status')}>{cons == null ? '—' : over > threshold ? <Chip tone="bad">{t('fuel.over')} +{Math.round(over * 100)} %</Chip> : <Chip tone="ok">{t('fuel.ok')}</Chip>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
