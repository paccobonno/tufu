import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/data'
import { useProfile } from '../lib/session'
import { EntityForm } from '../lib/crud'
import { STATION_FIELDS, VOUCHER_FIELDS, today } from '../lib/entities'
import { focusField, friendlyError } from '../lib/errors'
import { locale, day } from '../lib/i18n'
import type { Settings } from '../lib/settings'
import type { FuelStation, FuelVoucher, Vehicle } from '../lib/types'
import Icon from './Icon'

/** Fenêtre d'un bon : formulaire d'émission (numéro, station, signature) ou saisie simple d'un bon reçu. */
export default function VoucherForm({ form, settings, onClose, onSaved }: { form: Partial<FuelVoucher>; settings: Settings | null; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  if (form.issued) return settings ? <Issue form={form} settings={settings} onClose={onClose} onSaved={onSaved} /> : null
  return <EntityForm table="fuel_vouchers" fields={VOUCHER_FIELDS} initial={form as Record<string, unknown>} title={form.id ? t('crud.edit') : t('fuel.new')} onClose={onClose} onSaved={onSaved} />
}

const n = (x: string | number) => Number(String(x).replace(',', '.'))
const show = (x: number, d = 2) => new Intl.NumberFormat(locale(), { minimumFractionDigits: d === 2 ? 2 : 0, maximumFractionDigits: d }).format(x)

function Issue({ form, settings, onClose, onSaved }: { form: Partial<FuelVoucher>; settings: Settings; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const owner = useProfile().role === 'owner'
  const stations = useTable<FuelStation>('fuel_stations', '*', 'name')
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const drivers = useTable<{ id: string; full_name: string; default_vehicle_id: string | null }>('drivers', 'id,full_name,default_vehicle_id', 'full_name').rows
  const may = owner || settings.operator_can_sign !== false, canSign = may && !!settings.signature_path, canStamp = may && !!settings.stamp_path
  const [by, setBy] = useState<'amount' | 'liters'>(form.id ? 'liters' : 'amount')
  const [f, setF] = useState({
    station_id: form.station_id ?? '', vehicle_id: form.vehicle_id ?? '', driver_id: form.driver_id ?? '', filled_at: (form.filled_at ?? today()).slice(0, 10), odometer_km: form.odometer_km != null ? String(form.odometer_km) : '',
    price: String(form.price_per_liter ?? (Number(settings.fuel_price) || '')), qty: form.id ? String(Math.round(Number(form.liters) * 100) / 100) : '', sign: form.id ? !!form.with_signature : canSign, stamp: form.id ? !!form.with_stamp : canStamp, keep: false,
  })
  const [errs, setErrs] = useState<Record<string, string>>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false), [adding, setAdding] = useState(false)
  const [saved, setSaved] = useState<FuelVoucher | null>(null)
  const ref = useRef<HTMLFormElement>(null)
  const set = (k: keyof typeof f, v: string | boolean) => { setF((x) => ({ ...x, [k]: v })); setErrs(({ [k]: _, ...rest }) => rest); setError('') }
  const station = stations.rows.find((s) => s.id === f.station_id)
  const pickStation = (id: string, list = stations.rows) => { const s = list.find((x) => x.id === id); setF((x) => ({ ...x, station_id: id, keep: false, price: s?.price_per_liter ? String(s.price_per_liter) : Number(settings.fuel_price) ? String(settings.fuel_price) : x.price })); setErrs(({ station_id: _a, price: _b, ...rest }) => rest) }
  const pickVehicle = (id: string) => { set('vehicle_id', id); const d = drivers.find((x) => x.default_vehicle_id === id); if (d) setF((x) => ({ ...x, driver_id: d.id })) }
  // Chauffeur habituel du véhicule proposé à l'ouverture
  useEffect(() => { if (!form.id && f.vehicle_id && !f.driver_id) { const d = drivers.find((x) => x.default_vehicle_id === f.vehicle_id); if (d) setF((x) => ({ ...x, driver_id: d.id })) } }, [drivers]) // eslint-disable-line react-hooks/exhaustive-deps
  const price = n(f.price), qty = n(f.qty), ok = price > 0 && qty > 0
  // Quantité à 4 décimales : litres × prix redonne exactement le montant demandé
  const same = form.id && by === 'liters' && f.qty === String(Math.round(Number(form.liters) * 100) / 100)
  const liters = !ok ? 0 : same ? Number(form.liters) : by === 'liters' ? qty : Math.round((qty / price) * 1e4) / 1e4
  const total = Math.round(liters * price * 100) / 100
  const swap = (k: 'amount' | 'liters') => { if (k === by) return; setBy(k); if (ok) setF((x) => ({ ...x, qty: String(k === 'amount' ? total : Math.round(liters * 100) / 100) })) }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const wrong: Record<string, string> = {}
    if (!f.station_id) wrong.station_id = t('err.requiredField', { field: t('f.station') })
    if (!f.vehicle_id) wrong.vehicle_id = t('err.requiredField', { field: t('f.vehicle') })
    if (!f.filled_at) wrong.filled_at = t('err.requiredField', { field: t('f.date') })
    if (!(price > 0)) wrong.price = t('err.positive', { field: t('f.ppl') })
    if (!(qty > 0)) wrong.qty = t('err.positive', { field: t(by === 'amount' ? 'f.amount' : 'f.liters') })
    if (f.odometer_km && !(n(f.odometer_km) >= 0 && Number.isInteger(n(f.odometer_km)))) wrong.odometer_km = t('err.invalidField', { field: t('f.odometer') })
    const keys = Object.keys(wrong)
    if (keys.length) { setErrs(wrong); setError(keys.length === 1 ? wrong[keys[0]] : t('chk.several', { n: keys.length })); focusField(ref.current, keys[0]); return }
    const row = { station_id: f.station_id, vehicle_id: f.vehicle_id, driver_id: f.driver_id || null, filled_at: f.filled_at, liters, price_per_liter: price, odometer_km: f.odometer_km ? n(f.odometer_km) : null, with_signature: f.sign, with_stamp: f.stamp }
    setBusy(true)
    const q = form.id ? supabase.from('fuel_vouchers').update(row).eq('id', form.id) : supabase.from('fuel_vouchers').insert({ ...row, issued: true })
    const { data, error: bad } = await q.select('*').single()
    if (!bad && f.keep) await supabase.from('fuel_stations').update({ price_per_liter: price }).eq('id', f.station_id)
    setBusy(false)
    if (bad || !data) { setError(friendlyError(bad).message || t('err.generic')); return }
    onSaved(); setSaved(data as FuelVoucher)
  }
  const field = (k: string) => ({ 'data-field': k, className: errs[k] ? 'bad' : '' })
  const bad = (k: string) => errs[k] && <small className="ferr">{errs[k]}</small>

  if (saved) return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg sm" role="dialog" aria-modal="true" aria-label={t('bg.title')}>
        <h2>{t('bg.ready')} <bdi dir="ltr">{saved.ref}</bdi></h2>
        <dl className="ivt"><div><dt>{t('f.station')}</dt><dd><bdi>{saved.station}</bdi></dd></div><div><dt>{t('f.vehicle')}</dt><dd><bdi dir="ltr">{vehicles.find((v) => v.id === saved.vehicle_id)?.plate}</bdi></dd></div><div><dt>{t('f.date')}</dt><dd>{day(saved.filled_at)}</dd></div>
          <div><dt>{t('f.liters')}</dt><dd>{show(Number(saved.liters))}</dd></div><div className="big"><dt>{t('bg.total')}</dt><dd>{show(Number(saved.liters) * Number(saved.price_per_liter))} DH</dd></div></dl>
        <div className="row"><button type="button" className="btn ghost" onClick={onClose}>{t('common.close')}</button><VoucherActions id={saved.id} big /></div>
      </div>
    </div>
  )
  return (<>
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="dlg" onSubmit={submit} noValidate ref={ref}>
        <h2>{form.id ? `${t('crud.edit')} · ${form.ref}` : t('bg.create')}</h2>
        <div className="fg">
          <div className="w stp">
            <label {...field('station_id')}>{t('f.station')}<select value={f.station_id} onChange={(e) => pickStation(e.target.value)}><option value="">{t('bg.pickStation')}</option>{stations.rows.map((s) => <option key={s.id} value={s.id}>{[s.name, s.city].filter(Boolean).join(' · ')}</option>)}</select>{bad('station_id')}</label>
            <button type="button" className="btn ghost" onClick={() => setAdding(true)}><Icon name="plus" size={18} /> {t('st.new')}</button>
          </div>
          {station && <p className="w note stinfo"><Icon name="pin" size={18} /><span>{[station.address, station.city, station.phone, station.ice && `ICE ${station.ice}`].filter(Boolean).map((x) => <bdi key={x}>{x}</bdi>)}{!station.address && !station.phone && t('st.noDetails')}</span></p>}
          <label {...field('vehicle_id')}>{t('f.vehicle')}<select value={f.vehicle_id} onChange={(e) => pickVehicle(e.target.value)}><option value="">—</option>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate}</option>)}</select>{bad('vehicle_id')}</label>
          <label>{t('f.driver')}<select value={f.driver_id} onChange={(e) => set('driver_id', e.target.value)}><option value="">—</option>{drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}</select></label>
          <label {...field('price')}>{t('f.ppl')}<input type="number" min={0} step="any" inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value)} />{bad('price')}</label>
          <div className={`lbl${errs.qty ? ' bad' : ''}`} data-field="qty">
            <span className="seg" role="group">{(['amount', 'liters'] as const).map((k) => <button key={k} type="button" aria-pressed={by === k} onClick={() => swap(k)}>{t(k === 'amount' ? 'f.amount' : 'f.liters')}</button>)}</span>
            <input type="number" min={0} step="any" inputMode="decimal" value={f.qty} onChange={(e) => set('qty', e.target.value)} aria-label={t(by === 'amount' ? 'f.amount' : 'f.liters')} />{bad('qty')}
          </div>
          {station && price > 0 && Number(station.price_per_liter) !== price && <label className="w ck"><input type="checkbox" checked={f.keep} onChange={(e) => set('keep', e.target.checked)} />{t('bg.keepPrice', { name: station.name })}</label>}
          <div className="w bgt"><span>{ok ? `${show(liters)} L × ${show(price)}` : t('bg.total')}</span><b><bdi dir="ltr">{show(total)} DH</bdi></b></div>
          <label {...field('filled_at')}>{t('f.date')}<input type="date" value={f.filled_at} onChange={(e) => set('filled_at', e.target.value)} />{bad('filled_at')}</label>
          <label {...field('odometer_km')}>{t('f.odometer')}<input type="number" min={0} inputMode="numeric" value={f.odometer_km} onChange={(e) => set('odometer_km', e.target.value)} />{bad('odometer_km')}</label>
          <div className="w lbl">{t('bg.sign')}
            <div className="checks">
              <label className={f.sign ? 'on' : ''}><input type="checkbox" checked={f.sign} disabled={!canSign && !f.sign} onChange={(e) => set('sign', e.target.checked)} />{t('bg.withSignature')}</label>
              <label className={f.stamp ? 'on' : ''}><input type="checkbox" checked={f.stamp} disabled={!canStamp && !f.stamp} onChange={(e) => set('stamp', e.target.checked)} />{t('bg.withStamp')}</label>
            </div>
            <small className="note">{!may ? t('bg.notAllowed') : !settings.signature_path || !settings.stamp_path ? <>{t('bg.setup')} {owner && <Link className="lnk" to="/settings#set-stamp">{t('stamp.title')}</Link>}</> : t('bg.handSign')}</small>
          </div>
        </div>
        {error && <p className="errbox" role="alert">{error}</p>}
        <div className="row"><button type="button" className="btn ghost" onClick={onClose}>{t('common.cancel')}</button><button className="btn em" disabled={busy}>{form.id ? t('common.save') : t('bg.issue')}</button></div>
      </form>
    </div>
    {adding && <EntityForm table="fuel_stations" fields={STATION_FIELDS} initial={{}} title={t('st.new')} onClose={() => setAdding(false)} onSaved={async (id) => {
      const { data } = await supabase.from('fuel_stations').select('*').order('name'); const list = (data ?? []) as FuelStation[]
      stations.setRows(list); if (id) pickStation(id, list)
    }} />}
  </>)
}

/** Imprimer / télécharger un bon émis. */
export function VoucherActions({ id, big }: { id: string; big?: boolean }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false), [err, setErr] = useState(false)
  const run = (what: 'printVoucher' | 'downloadVoucher') => async () => {
    setBusy(true); setErr(false)
    try { const m = await import('../lib/voucherPdf'); await m[what](id) } catch (e) { console.error('pdf', e); setErr(true) }
    setBusy(false)
  }
  if (big) return <>{err && <span className="ferr">{t('err.generic')}</span>}<button type="button" className="btn ghost" disabled={busy} onClick={run('downloadVoucher')}><Icon name="download" size={18} />PDF</button><button type="button" className="btn em" disabled={busy} onClick={run('printVoucher')}><Icon name="print" size={18} />{t('bg.print')}</button></>
  return <><button className="ib" disabled={busy} onClick={run('printVoucher')} aria-label={t('bg.print')} title={err ? t('err.generic') : t('bg.print')}><Icon name="print" size={18} /></button><button className="ib" disabled={busy} onClick={run('downloadVoucher')} aria-label={t('pdf.download')} title={t('pdf.download')}><Icon name="download" size={18} /></button></>
}
