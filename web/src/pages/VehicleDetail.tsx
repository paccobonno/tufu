import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { day, money } from '../lib/i18n'
import { useSettings } from '../lib/settings'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { VEHICLE_FIELDS, today } from '../lib/entities'
import { fuelStats } from '../lib/fuel'
import type { FuelVoucher, Mission, Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import PageHead from '../components/PageHead'
import { usePaged } from '../lib/paged'
import VoucherForm from '../components/VoucherDialog'
import VoucherTable from '../components/VoucherTable'
import { useDocChip } from './Fleet'

export default function VehicleDetail() {
  const { id } = useParams()
  const { t } = useTranslation()
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate')
  const vouchers = useTable<FuelVoucher>('fuel_vouchers', '*', 'filled_at')
  const missions = useTable<Mission>('missions', '*, clients(name)', 'planned_at').rows.filter((m) => m.vehicle_id === id)
  const { settings } = useSettings()
  const vp = usePending('vehicles'), fp = usePending('fuel_vouchers')
  const [vForm, setVForm] = useState<Partial<Vehicle> | null>(null)
  const [fForm, setFForm] = useState<Partial<FuelVoucher> | null>(null)
  const doc = useDocChip()
  const ml = usePaged(missions, null, '', { of: (m) => m.status, keys: ['planned', 'en_route', 'paused', 'delivered', 'cancelled'], label: (k) => t(`status.${k}`) })
  const v = vehicles.rows.find((x) => x.id === id)
  if (!v) return <p className="note">{vehicles.loading ? t('common.loading') : t('common.empty')}</p>
  const s = fuelStats(vouchers.rows, v, settings)
  const mine = vouchers.rows.filter((f) => f.vehicle_id === v.id)

  return (
    <>
      <Link to="/fleet" className="back"><Icon name="back" size={18} /> {t('fleet.back')}</Link>
      <PageHead title={v.plate} sub={`${v.model ?? ''} · ${t(`kind.${v.kind}`)}`}>
        <RowActions table="vehicles" id={v.id} label={v.plate} pending={vp.pending} onEdit={() => setVForm(v)} onChanged={() => { vehicles.reload(); vp.reloadPending() }} />
      </PageHead>
      <div className="kv">
        <div><span>{t('f.status')}</span><Chip tone={v.status === 'maintenance' ? 'warn' : 'ok'}>{t(`vstatus.${v.status}`)}</Chip></div>
        <div><span>{t('f.odometer')}</span><b>{money(v.odometer_km)} km</b></div>
        <div><span>{t('f.insurance')}</span>{doc(v.insurance_until)}</div>
        <div><span>{t('f.inspection')}</span>{doc(v.inspection_until)}</div>
        <div><span>{t('f.agrement')}</span>{v.agrement_until ? doc(v.agrement_until) : <span className="note">—</span>}</div>
        <div><span>{t('f.vignette')}</span>{v.vignette_until ? doc(v.vignette_until) : <span className="note">—</span>}</div>
      </div>
      <div className="kpis" style={{ marginTop: 16 }}>
        <div className="kpi"><b>{money(s.liters)}</b><span>{t('f.liters')}</span></div>
        <div className="kpi"><b>{money(s.amount)}</b><span>{t('f.amount')}</span></div>
        <div className={`kpi${s.over != null && s.over > (settings?.overconsumption_pct ?? 12) ? ' al' : ''}`}><b>{s.cons != null ? s.cons.toFixed(1) : '—'}</b><span>{t('f.consumption')}</span></div>
      </div>
      <div className="card scroll">
        <h2 className="hrow">{t('fuel.vouchers')}
          <span className="acts"><button className="btn em sm" onClick={() => setFForm({ issued: true, vehicle_id: v.id })}><Icon name="print" size={18} /> {t('bg.create')}</button>
          <button className="btn ghost sm" onClick={() => setFForm({ vehicle_id: v.id, filled_at: today(), price_per_liter: settings?.fuel_price ?? 0 })}><Icon name="plus" size={18} /> {t('fuel.new')}</button></span>
        </h2>
        <VoucherTable vouchers={mine} vehicles={vehicles.rows} pending={fp.pending} onEdit={setFForm} onChanged={() => { vouchers.reload(); fp.reloadPending() }} />
      </div>
      <div className="card scroll" style={{ marginTop: 16 }}>
        <h2>{t('fleet.history')}</h2>
        {ml.tools}
        <table className="stack">
          <thead><tr><th>{t('f.ref')}</th><th>{t('f.date')}</th><th>{t('f.client')}</th><th>{t('f.origin')}</th><th>{t('f.destination')}</th><th className="num">{t('f.price')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {ml.view.map((m) => (
              <tr key={m.id}><td data-l={t('f.ref')}><b>{m.ref}</b></td><td data-l={t('f.date')}>{day(m.planned_at)}</td><td data-l={t('f.client')}>{m.clients?.name ?? '—'}</td><td data-l={t('f.origin')}>{m.origin}</td><td data-l={t('f.destination')}>{m.destination}</td><td data-l={t('f.price')} className="num">{money(m.price)}</td><td data-l={t('f.status')}><Chip tone={m.status}>{t(`status.${m.status}`)}</Chip></td></tr>
            ))}
            {!ml.view.length && <tr><td colSpan={7}>{ml.none}</td></tr>}
          </tbody>
        </table>
        {ml.pager}
      </div>
      {vForm && <EntityForm table="vehicles" fields={VEHICLE_FIELDS} initial={vForm as Record<string, unknown>} title={t('crud.edit')} onClose={() => setVForm(null)} onSaved={vehicles.reload} />}
      {fForm && <VoucherForm form={fForm} settings={settings} onClose={() => setFForm(null)} onSaved={vouchers.reload} />}
    </>
  )
}
