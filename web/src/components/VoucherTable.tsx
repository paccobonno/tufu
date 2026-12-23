import { useTranslation } from 'react-i18next'
import { day, money } from '../lib/i18n'
import type { FuelVoucher, Vehicle } from '../lib/types'
import { RowActions } from '../lib/crud'

export default function VoucherTable({ vouchers, vehicles, pending, onEdit, onChanged }: {
  vouchers: FuelVoucher[]; vehicles: Vehicle[]; pending: Set<string>; onEdit: (v: FuelVoucher) => void; onChanged: () => void
}) {
  const { t } = useTranslation()
  const plate = (id: string) => vehicles.find((v) => v.id === id)?.plate ?? '—'
  return (
    <table className="stack">
      <thead><tr><th>{t('f.date')}</th><th>{t('f.vehicle')}</th><th>{t('f.ref2')}</th><th>{t('f.station')}</th><th className="num">{t('f.liters')}</th><th className="num">{t('f.ppl')}</th><th className="num">{t('f.amount')}</th><th className="num">{t('f.odometer')}</th><th /></tr></thead>
      <tbody>
        {vouchers.map((f) => (
          <tr key={f.id}>
            <td data-l={t('f.date')}>{day(f.filled_at)}</td><td data-l={t('f.vehicle')}><bdi dir="ltr">{plate(f.vehicle_id)}</bdi></td>
            <td data-l={t('f.ref2')}>{f.ref ?? '—'}</td><td data-l={t('f.station')}>{f.station ?? '—'}</td>
            <td data-l={t('f.liters')} className="num">{money(f.liters)}</td><td data-l={t('f.ppl')} className="num">{Number(f.price_per_liter).toFixed(2)}</td>
            <td data-l={t('f.amount')} className="num"><b>{money(f.liters * f.price_per_liter)}</b></td><td data-l={t('f.odometer')} className="num">{f.odometer_km != null ? money(f.odometer_km) : '—'}</td>
            <td><RowActions table="fuel_vouchers" id={f.id} label={`${f.ref ?? day(f.filled_at)} · ${plate(f.vehicle_id)}`} pending={pending} onEdit={() => onEdit(f)} onChanged={onChanged} /></td>
          </tr>
        ))}
        {!vouchers.length && <tr><td colSpan={9}>{t('common.empty')}</td></tr>}
      </tbody>
    </table>
  )
}
