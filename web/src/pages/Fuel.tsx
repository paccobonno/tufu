import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { money } from '../lib/i18n'
import { useSettings } from '../lib/settings'
import { EntityForm, usePending } from '../lib/crud'
import { VOUCHER_FIELDS, today } from '../lib/entities'
import { fuelStats } from '../lib/fuel'
import type { FuelVoucher, Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'
import VoucherTable from '../components/VoucherTable'

export default function Fuel() {
  const { t } = useTranslation()
  const vouchers = useTable<FuelVoucher>('fuel_vouchers', '*', 'filled_at')
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const { settings } = useSettings()
  const { pending, reloadPending } = usePending('fuel_vouchers')
  const [form, setForm] = useState<Partial<FuelVoucher> | null>(null)
  const threshold = settings?.overconsumption_pct ?? 12
  const vl = usePaged(vehicles, (v) => [v.plate, v.model])
  return (
    <>
      <PageHead title={t('nav.fuel')} sub={settings ? `${t('s.fuel_price')} : ${settings.fuel_price}` : undefined}>
        <button className="btn em" onClick={() => setForm({ vehicle_id: vehicles[0]?.id, filled_at: today(), price_per_liter: settings?.fuel_price ?? 0 })}><Icon name="plus" size={18} /> {t('fuel.new')}</button>
      </PageHead>
      <div className="card scroll">
        <h2>{t('fuel.byVehicle')}</h2>
        {vl.tools}
        <table className="stack">
          <thead><tr><th>{t('f.vehicle')}</th><th className="num">{t('f.liters')}</th><th className="num">{t('f.amount')}</th><th className="num">km</th><th className="num">{t('f.consumption')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {vl.view.map((v) => {
              const s = fuelStats(vouchers.rows, v, settings)
              return (
                <tr key={v.id}>
                  <td data-l={t('f.vehicle')}><Link className="lnk" to={`/fleet/${v.id}`}><b><bdi dir="ltr">{v.plate}</bdi></b></Link></td>
                  <td data-l={t('f.liters')} className="num">{money(s.liters)}</td><td data-l={t('f.amount')} className="num">{money(s.amount)}</td>
                  <td data-l="km" className="num">{money(s.km)}</td><td data-l={t('f.consumption')} className="num">{s.cons != null ? s.cons.toFixed(1) : '—'}</td>
                  <td data-l={t('f.status')}>{s.over == null ? '—' : s.over > threshold ? <Chip tone="bad">{t('fuel.over')} +{Math.round(s.over)} %</Chip> : <Chip tone="ok">{t('fuel.ok')}</Chip>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {vl.pager}
      </div>
      <div className="card scroll" style={{ marginTop: 16 }}>
        <h2>{t('fuel.vouchers')}</h2>
        <VoucherTable vouchers={vouchers.rows} vehicles={vehicles} pending={pending} onEdit={setForm} onChanged={() => { vouchers.reload(); reloadPending() }} />
      </div>
      {form && <EntityForm table="fuel_vouchers" fields={VOUCHER_FIELDS} initial={form as Record<string, unknown>} title={form.id ? t('crud.edit') : t('fuel.new')} onClose={() => setForm(null)} onSaved={vouchers.reload} />}
    </>
  )
}
