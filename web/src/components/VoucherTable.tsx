import { useTranslation } from 'react-i18next'
import { day, money } from '../lib/i18n'
import type { FuelVoucher, Vehicle } from '../lib/types'
import { usePaged } from '../lib/paged'
import { RowActions } from '../lib/crud'
import { VoucherActions } from './VoucherDialog'

export default function VoucherTable({ vouchers, vehicles, pending, onEdit, onChanged }: {
  vouchers: FuelVoucher[]; vehicles: Vehicle[]; pending: Set<string>; onEdit: (v: FuelVoucher) => void; onChanged: () => void
}) {
  const { t } = useTranslation()
  const plate = (id: string) => vehicles.find((v) => v.id === id)?.plate ?? '—'
  const list = usePaged(vouchers, (f) => [day(f.filled_at), plate(f.vehicle_id), f.ref, f.station], '',
    { of: (f) => (f.issued ? 'issued' : 'received'), keys: ['issued', 'received'], label: (k) => t(`bg.${k}`) })
  return (<>
    {list.tools}
    <table className="stack">
      <thead><tr><th>{t('f.date')}</th><th>{t('f.vehicle')}</th><th>{t('f.ref2')}</th><th>{t('f.station')}</th><th className="num">{t('f.liters')}</th><th className="num">{t('f.ppl')}</th><th className="num">{t('f.amount')}</th><th className="num">{t('f.odometer')}</th><th /></tr></thead>
      <tbody>
        {list.view.map((f) => (
          <tr key={f.id}>
            <td data-l={t('f.date')}>{day(f.filled_at)}</td><td data-l={t('f.vehicle')}><bdi dir="ltr">{plate(f.vehicle_id)}</bdi></td>
            <td data-l={t('f.ref2')}><bdi dir="ltr">{f.ref ?? '—'}</bdi>{f.issued && <div className="note">{t('bg.issued')}</div>}</td><td data-l={t('f.station')}>{f.station ?? '—'}</td>
            <td data-l={t('f.liters')} className="num">{money(f.liters)}</td><td data-l={t('f.ppl')} className="num">{Number(f.price_per_liter).toFixed(2)}</td>
            <td data-l={t('f.amount')} className="num"><b>{money(f.liters * f.price_per_liter)}</b></td><td data-l={t('f.odometer')} className="num">{f.odometer_km != null ? money(f.odometer_km) : '—'}</td>
            <td><span className="acts">{f.issued && <VoucherActions id={f.id} />}<RowActions table="fuel_vouchers" id={f.id} label={`${f.ref ?? day(f.filled_at)} · ${plate(f.vehicle_id)}`} pending={pending} onEdit={() => onEdit(f)} onChanged={onChanged} /></span></td>
          </tr>
        ))}
        {!list.view.length && <tr><td colSpan={9}>{list.none}</td></tr>}
      </tbody>
    </table>
    {list.pager}
  </>)
}
