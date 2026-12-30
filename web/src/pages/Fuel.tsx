import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { money } from '../lib/i18n'
import { useSettings } from '../lib/settings'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { STATION_FIELDS, today } from '../lib/entities'
import { fuelStats } from '../lib/fuel'
import type { FuelStation, FuelVoucher, Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'
import VoucherTable from '../components/VoucherTable'
import VoucherForm from '../components/VoucherDialog'

const TABS = ['vouchers', 'byVehicle', 'stations'] as const

export default function Fuel() {
  const { t } = useTranslation()
  const vouchers = useTable<FuelVoucher>('fuel_vouchers', '*', 'filled_at')
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const stations = useTable<FuelStation>('fuel_stations', '*', 'name')
  const { settings } = useSettings()
  const vp = usePending('fuel_vouchers'), sp = usePending('fuel_stations')
  const [tab, setTab] = useState<(typeof TABS)[number]>('vouchers')
  const [form, setForm] = useState<Partial<FuelVoucher> | null>(null)
  const [sForm, setSForm] = useState<Record<string, unknown> | null>(null)
  const threshold = settings?.overconsumption_pct ?? 12
  const state = (v: Vehicle) => { const { over } = fuelStats(vouchers.rows, v, settings); return over == null ? 'none' : over > threshold ? 'over' : 'ok' }
  const vl = usePaged(vehicles, (v) => [v.plate, v.model], '', { of: state, keys: ['ok', 'over', 'none'], label: (k) => t(`fuel.${k}`) })
  const sl = usePaged(stations.rows, (s) => [s.name, s.address, s.city, s.phone, s.ice])
  /** Bons de chaque station : par lien, ou par nom pour les bons plus anciens. */
  const used = (s: FuelStation) => vouchers.rows.filter((f) => (f.station_id ? f.station_id === s.id : f.station?.trim().toLowerCase() === s.name.trim().toLowerCase()))
  return (
    <>
      <PageHead title={t('nav.fuel')} sub={settings ? `${t('s.fuel_price')} : ${settings.fuel_price}` : undefined}>
        <span className="acts hact"><button className="btn ghost" onClick={() => setForm({ vehicle_id: vehicles[0]?.id, filled_at: today(), price_per_liter: settings?.fuel_price ?? 0 })}><Icon name="plus" size={18} /> {t('fuel.new')}</button>
        <button className="btn em" onClick={() => setForm({ issued: true })}><Icon name="print" size={18} /> {t('bg.create')}</button></span>
      </PageHead>
      <div className="tabs" role="tablist">
        {TABS.map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`fuel.${k}`)}</button>)}
      </div>
      {tab === 'vouchers' && <div className="card scroll">
        <VoucherTable vouchers={vouchers.rows} vehicles={vehicles} pending={vp.pending} onEdit={setForm} onChanged={() => { vouchers.reload(); vp.reloadPending() }} />
      </div>}
      {tab === 'byVehicle' && <div className="card scroll">
        {vl.tools}
        <table className="stack">
          <thead><tr><th>{t('f.vehicle')}</th><th className="num">{t('f.liters')}</th><th className="num">{t('f.amount')}</th><th className="num">km</th><th className="num">{t('f.consumption')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {vl.view.map((v) => {
              const s = fuelStats(vouchers.rows, v, settings), st = state(v)
              return (
                <tr key={v.id}>
                  <td data-l={t('f.vehicle')}><Link className="lnk" to={`/fleet/${v.id}`}><b><bdi dir="ltr">{v.plate}</bdi></b></Link></td>
                  <td data-l={t('f.liters')} className="num">{money(s.liters)}</td><td data-l={t('f.amount')} className="num">{money(s.amount)}</td>
                  <td data-l="km" className="num">{money(s.km)}</td><td data-l={t('f.consumption')} className="num">{s.cons != null ? s.cons.toFixed(1) : '—'}</td>
                  <td data-l={t('f.status')}>{st === 'none' ? '—' : <Chip tone={st === 'over' ? 'bad' : 'ok'}>{t(`fuel.${st}`)}{st === 'over' && ` +${Math.round(s.over!)} %`}</Chip>}</td>
                </tr>
              )
            })}
            {!vl.view.length && <tr><td colSpan={6}>{vl.none}</td></tr>}
          </tbody>
        </table>
        {vl.pager}
      </div>}
      {tab === 'stations' && <div className="card scroll">
        <h2 className="hrow">{t('fuel.stations')}<button className="btn em sm" onClick={() => setSForm({})}><Icon name="plus" size={18} /> {t('st.new')}</button></h2>
        <p className="note">{t('st.help')}</p>
        {sl.tools}
        <table className="stack">
          <thead><tr><th>{t('f.station')}</th><th>{t('s.address')}</th><th>{t('f.phone')}</th><th>{t('s.ice')}</th><th className="num">{t('f.ppl')}</th><th className="num">{t('fuel.vouchers')}</th><th className="num">{t('f.amount')}</th><th /></tr></thead>
          <tbody>
            {sl.view.map((s) => { const l = used(s); return (
              <tr key={s.id}>
                <td data-l={t('f.station')}><b>{s.name}</b></td><td data-l={t('s.address')}>{[s.address, s.city].filter(Boolean).join(', ') || '—'}</td>
                <td data-l={t('f.phone')}><bdi dir="ltr">{s.phone ?? '—'}</bdi></td><td data-l={t('s.ice')}><bdi dir="ltr">{s.ice ?? '—'}</bdi></td>
                <td data-l={t('f.ppl')} className="num">{s.price_per_liter ? Number(s.price_per_liter).toFixed(2) : '—'}</td><td data-l={t('fuel.vouchers')} className="num">{l.length}</td>
                <td data-l={t('f.amount')} className="num">{money(l.reduce((n, f) => n + f.liters * f.price_per_liter, 0))}</td>
                <td><RowActions table="fuel_stations" id={s.id} label={s.name} pending={sp.pending} onEdit={() => setSForm(s as unknown as Record<string, unknown>)} onChanged={() => { stations.reload(); sp.reloadPending() }} /></td>
              </tr>) })}
            {!sl.view.length && <tr><td colSpan={8}>{sl.none}</td></tr>}
          </tbody>
        </table>
        {sl.pager}
      </div>}
      {form && <VoucherForm form={form} settings={settings} onClose={() => setForm(null)} onSaved={() => { vouchers.reload(); stations.reload() }} />}
      {sForm && <EntityForm table="fuel_stations" fields={STATION_FIELDS} initial={sForm} title={sForm.id ? t('crud.edit') : t('st.new')} onClose={() => setSForm(null)} onSaved={() => stations.reload()} />}
    </>
  )
}
