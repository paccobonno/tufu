import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/data'
import { day, money } from '../lib/i18n'
import type { Client, ClientOrder, Driver, Mission, Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import MissionDocsDialog from '../components/MissionDocsDialog'
import Icon from '../components/Icon'
import PageHead from '../components/PageHead'
import { estimateTrip, roadKm, useSettings } from '../lib/settings'
import { useProfile } from '../lib/session'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { MISSION_EDIT_FIELDS } from '../lib/entities'

type Geo = { name: string; lat: number; lng: number }

/** Géocodage simple via Nominatim (OpenStreetMap), limité au Maroc. À remplacer par votre service en production. */
async function geocode(q: string): Promise<Geo | null> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ma&q=${encodeURIComponent(q)}`)
    const j = await r.json()
    return j[0] ? { name: q, lat: +j[0].lat, lng: +j[0].lon } : null
  } catch { return null }
}

const empty = { order_id: '', client_id: '', origin: '', destination: '', cargo: '', quantity: '', vehicle_id: '', driver_id: '', price: '' }

export default function Missions() {
  const { t } = useTranslation()
  const [docs, setDocs] = useState<{ id: string; ref: string } | null>(null)
  const { rows, reload } = useTable<Mission>('missions', '*, clients(name), client_orders(reference)', 'planned_at')
  const clients = useTable<Client>('clients', 'id,name', 'name').rows
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const drivers = useTable<Driver>('drivers', '*', 'full_name').rows
  const orders = useTable<ClientOrder>('client_orders', 'id,reference,label,client_id,status', 'reference').rows
  // Arrivée depuis un ordre de transport : formulaire pré-rempli
  useEffect(() => {
    const o = new URLSearchParams(window.location.search).get('order')
    const ord = o && orders.find((x) => x.id === o)
    if (ord) { setForm({ ...empty, order_id: ord.id, client_id: ord.client_id ?? '' }); window.history.replaceState(null, '', '/missions') }
  }, [orders.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState<typeof empty | null>(null)
  const [msg, setMsg] = useState('')
  const { settings } = useSettings()
  const me = useProfile()
  const { pending, reloadPending } = usePending('missions')
  const [edit, setEdit] = useState<Record<string, unknown> | null>(null)
  const [est, setEst] = useState<ReturnType<typeof estimateTrip> | null | 'nf'>(null)

  const runEstimate = async () => {
    if (!form || !settings) return
    const [o, d] = await Promise.all([geocode(form.origin), geocode(form.destination)])
    if (!o || !d) { setEst('nf'); return }
    const kind = vehicles.find((v) => v.id === form.vehicle_id)?.kind ?? 'truck'
    setEst(estimateTrip(settings, roadKm(o, d), kind))
  }

  useEffect(() => {
    const ch = supabase.channel('missions').on('postgres_changes', { event: '*', schema: 'public', table: 'missions' }, () => reload()).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [reload])

  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setForm((f) => f && { ...f, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form) return
    const [o, d] = await Promise.all([geocode(form.origin), geocode(form.destination)])
    const ref = `M-${new Date().getFullYear()}-${String(rows.length + 1).padStart(4, '0')}`
    const { error } = await supabase.from('missions').insert({
      ref, order_id: form.order_id || null, client_id: form.client_id || null, origin: form.origin, destination: form.destination,
      origin_lat: o?.lat ?? null, origin_lng: o?.lng ?? null, dest_lat: d?.lat ?? null, dest_lng: d?.lng ?? null,
      cargo: form.cargo || null, quantity: form.quantity || null,
      vehicle_id: form.vehicle_id || null, driver_id: form.driver_id || null, price: Number(form.price) || 0,
    })
    if (error) { setMsg(error.message); return }
    setForm(null); setMsg(t('missions.created')); reload()
  }

  const name = <T extends { id: string }>(list: T[], id: string | null, f: (x: T) => string) => { const x = list.find((y) => y.id === id); return x ? f(x) : '—' }

  return (
    <>
      <PageHead title={t('nav.missions')}>
        <button className="btn em" onClick={() => { setEst(null); setForm({ ...empty }) }}>+ {t('missions.new')}</button>
      </PageHead>
      {msg && <p className="note">{msg}</p>}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.ref')}</th><th>{t('f.date')}</th><th>{t('f.client')}</th><th>{t('f.origin')}</th><th>{t('f.destination')}</th><th>{t('f.cargo')}</th><th>{t('f.vehicle')}</th><th>{t('f.driver')}</th><th className="num">{t('f.price')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td data-l={t('f.ref')}><b>{m.ref}</b>{m.client_orders?.reference && <><br /><a className="lnk note" href={`/orders/${m.order_id}`}>{m.client_orders.reference}</a></>}</td><td data-l={t('f.date')}>{day(m.planned_at)}</td><td data-l={t('f.client')}>{m.clients?.name ?? '—'}</td>
                <td data-l={t('f.origin')}>{m.origin}</td><td data-l={t('f.destination')}>{m.destination}</td><td data-l={t('f.cargo')}>{[m.cargo, m.quantity].filter(Boolean).join(' · ')}</td>
                <td data-l={t('f.vehicle')}><bdi dir="ltr">{name(vehicles, m.vehicle_id, (v) => v.plate)}</bdi></td><td data-l={t('f.driver')}>{name(drivers, m.driver_id, (d) => d.full_name)}</td>
                <td data-l={t('f.price')} className="num">{money(m.price)}</td><td data-l={t('f.status')}><Chip tone={m.status}>{t(`status.${m.status}`)}</Chip></td>
                <td><span className="acts"><button className="ib" title={t('docs.title')} aria-label={t('docs.title')} onClick={() => setDocs({ id: m.id, ref: m.ref })}><Icon name="docs" size={18} /></button><RowActions table="missions" id={m.id} label={m.ref} pending={pending} onEdit={() => setEdit({ ...m, clients: undefined, client_orders: undefined })} onChanged={() => { reload(); reloadPending() }} /></span></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={11}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>

      {edit && <EntityForm table="missions" fields={MISSION_EDIT_FIELDS} initial={edit} title={t('crud.edit')} onClose={() => setEdit(null)} onSaved={reload} />}
      {form && (
        <div className="ov" onClick={(e) => e.target === e.currentTarget && setForm(null)}>
          <form className="dlg" onSubmit={submit}>
            <h2>{t('missions.new')}</h2>
            <div className="fg">
              <label>{t('f.client')}<select value={form.client_id} onChange={set('client_id')}><option value="">—</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label>{t('co.ref')}<select value={form.order_id} onChange={(e) => { const o = orders.find((x) => x.id === e.target.value); setForm((f) => f && { ...f, order_id: e.target.value, client_id: o?.client_id ?? f.client_id }) }}><option value="">—</option>{orders.filter((o) => o.status !== 'cancelled' && (!form.client_id || o.client_id === form.client_id)).map((o) => <option key={o.id} value={o.id}>{o.label ? `${o.reference} — ${o.label}` : o.reference}</option>)}</select></label>
              <label>{t('f.origin')}<input required value={form.origin} onChange={set('origin')} /></label>
              <label>{t('f.destination')}<input required value={form.destination} onChange={set('destination')} /></label>
              <label>{t('f.cargo')}<input value={form.cargo} onChange={set('cargo')} /></label>
              <label>{t('f.quantity')}<input value={form.quantity} onChange={set('quantity')} /></label>
              <label>{t('f.vehicle')}<select value={form.vehicle_id} onChange={set('vehicle_id')}><option value="">—</option>{vehicles.filter((v) => v.status !== 'maintenance').map((v) => <option key={v.id} value={v.id}>{v.plate}</option>)}</select></label>
              <label>{t('f.driver')}<select value={form.driver_id} onChange={set('driver_id')}><option value="">—</option>{drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}</select></label>
              <label className="w">{t('f.price')}<input type="number" min="0" inputMode="numeric" required value={form.price} onChange={set('price')} /></label>
            </div>
            <div className="est">
              <button type="button" className="btn ghost" onClick={runEstimate} disabled={!form.origin || !form.destination}>{t('est.run')}</button>
              {est === 'nf' && <span className="note">{t('est.notFound')}</span>}
              {est && est !== 'nf' && (
                <>
                  <div><b>{money(est.km)} km</b><span>{t('est.distance')}</span></div>
                  <div><b>{money(est.price)}</b><span>{t('est.price')}</span></div>
                  {me.role === 'owner' && <div><b>{money(est.cost)}</b><span>{t('est.cost')}</span></div>}
                  {me.role === 'owner' && <div><b className={est.margin < 15 ? 'neg' : 'pos'}>{est.margin} %</b><span>{t('est.margin')}</span></div>}
                  <button type="button" className="btn em" onClick={() => setForm((f) => f && { ...f, price: String(est.price) })}>{t('est.apply')}</button>
                </>
              )}
            </div>
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => setForm(null)}>{t('common.cancel')}</button>
              <button className="btn em">{t('common.save')}</button>
            </div>
          </form>
        </div>
      )}
      {docs && <MissionDocsDialog missionId={docs.id} title={docs.ref} onClose={() => setDocs(null)} />}
    </>
  )
}
