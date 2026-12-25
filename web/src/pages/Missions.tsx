import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { demoGeocode } from '@demo'
import { useTable } from '../lib/data'
import { day, money } from '../lib/i18n'
import type { Client, ClientOrder, Driver, Mission, Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import MissionDocsDialog from '../components/MissionDocsDialog'
import Icon from '../components/Icon'
import PageHead from '../components/PageHead'
import { estimateTrip, roadKm, useSettings } from '../lib/settings'
import { useProfile } from '../lib/session'
import { EntityForm, ExitPicker, RowActions, usePending } from '../lib/crud'
import { EXIT_CONTROLS, MISSION_CANCEL_FIELDS, MISSION_EDIT_FIELDS, QTY_UNITS, qtyText } from '../lib/entities'
import { friendlyError, focusField } from '../lib/errors'

type Geo = { name: string; lat: number; lng: number }

/** Géocodage simple via Nominatim (OpenStreetMap), limité au Maroc. À remplacer par votre service en production. */
async function geocode(q: string): Promise<Geo | null> {
  if (demoGeocode) return demoGeocode(q)
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ma&q=${encodeURIComponent(q)}`)
    const j = await r.json()
    return j[0] ? { name: q, lat: +j[0].lat, lng: +j[0].lon } : null
  } catch { return null }
}

const empty = { quantity_value: '', quantity_unit: 't', exit_controls: [] as string[], seal_number: '', order_id: '', order_ref: '', notes: '', client_id: '', origin: '', destination: '', cargo: '',  vehicle_id: '', driver_id: '', price: '' }

export default function Missions() {
  const { t } = useTranslation()
  const [docs, setDocs] = useState<{ id: string; ref: string } | null>(null)
  const { rows, reload } = useTable<Mission>('missions', '*, clients(name), client_orders(reference)', 'planned_at')
  const clients = useTable<Client>('clients', 'id,name', 'name').rows
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const drivers = useTable<Driver>('drivers', '*', 'full_name').rows
  const orders = useTable<ClientOrder>('client_orders', 'id,reference,label,client_id,status,price,notes,clients(name)', 'reference').rows
  const [params, setParams] = useSearchParams()
  const q = (params.get('q') ?? '').trim().toLowerCase()
  const [form, setForm] = useState<typeof empty | null>(null)
  // Arrivée depuis un ordre de transport : formulaire pré-rempli
  useEffect(() => {
    const ord = params.get('order') && orders.find((x) => x.id === params.get('order'))
    if (ord) { setForm(fromOrder({ ...empty }, ord)); setParams({}, { replace: true }) }
  }, [orders.length, params]) // eslint-disable-line react-hooks/exhaustive-deps
  // Bouton « Nouvelle mission » du tableau de bord
  useEffect(() => { if (params.get('new')) { setForm({ ...empty }); setParams({}, { replace: true }) } }, [params, setParams])
  const [msg, setMsg] = useState('')
  const { settings } = useSettings()
  const me = useProfile()
  const { pending, reloadPending } = usePending('missions')
  const [edit, setEdit] = useState<Record<string, unknown> | null>(null)
  const [cancel, setCancel] = useState<Mission | null>(null)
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

  /** Ordre choisi ou saisi : client, prix et note repris de l'ordre. */
  function fromOrder(f: typeof empty, o: ClientOrder): typeof empty {
    return { ...f, order_id: o.id, order_ref: o.reference, client_id: o.client_id ?? f.client_id, price: Number(o.price) > 0 ? String(o.price) : f.price, notes: o.notes ?? f.notes }
  }
  const pickOrder = (v: string) => setForm((f) => {
    if (!f) return f
    const o = orders.find((x) => x.reference.trim().toLowerCase() === v.trim().toLowerCase() && x.status !== 'cancelled')
    return o ? fromOrder({ ...f, order_ref: v }, o) : { ...f, order_ref: v, order_id: '' }
  })
  const [busy, setBusy] = useState(false)
  const [ferr, setFerr] = useState<{ field?: string; message: string } | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const fail = (message: string, field?: string) => { setFerr({ message, field }); focusField(formRef.current, field) }
  /** Propriétés d'un champ : repère pour le surligner en rouge s'il doit être corrigé. */
  const fp = (k: string, wide = false) => ({ 'data-field': k, className: `${wide ? 'w' : ''}${ferr?.field === k ? ' bad' : ''}` })
  const fe = (k: string) => (ferr?.field === k ? <small className="ferr">{ferr.message}</small> : null)
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => { setForm((f) => f && { ...f, [k]: e.target.value }); if (ferr?.field === k) setFerr(null) }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form || busy) return
    const labels: Record<string, string> = { origin: t('f.origin'), destination: t('f.destination'), price: t('f.price'), seal_number: t('exit.sealNo'), quantity_value: t('f.quantity'), ref: t('f.ref') }
    for (const k of ['origin', 'destination', 'price'] as const) if (!String(form[k]).trim()) return fail(t('err.requiredField', { field: labels[k] }), k)
    if (Number(form.price) < 0) return fail(t('err.positive', { field: labels.price }), 'price')
    if (form.quantity_value !== '' && Number(form.quantity_value) < 0) return fail(t('err.positive', { field: labels.quantity_value }), 'quantity_value')
    if (form.exit_controls.includes('sealed') && !form.seal_number.trim()) return fail(t('err.sealRequired'), 'seal_number')
    setBusy(true)
    const [o, d] = await Promise.all([geocode(form.origin), geocode(form.destination)])
    const prefix = `M-${new Date().getFullYear()}-`
    const next = Math.max(0, ...rows.filter((m) => m.ref.startsWith(prefix)).map((m) => Number(m.ref.slice(prefix.length)) || 0)) + 1
    const ref = `${prefix}${String(next).padStart(4, '0')}`
    const { error } = await supabase.from('missions').insert({
      ref, order_id: form.order_id || null, client_id: form.client_id || null, origin: form.origin, destination: form.destination,
      origin_lat: o?.lat ?? null, origin_lng: o?.lng ?? null, dest_lat: d?.lat ?? null, dest_lng: d?.lng ?? null,
      cargo: form.cargo || null, quantity_value: form.quantity_value === '' ? null : Number(form.quantity_value), quantity_unit: form.quantity_value === '' ? null : form.quantity_unit,
      vehicle_id: form.vehicle_id || null, driver_id: form.driver_id || null, price: Number(form.price) || 0, notes: form.notes || null, exit_controls: form.exit_controls, seal_number: form.exit_controls.includes('sealed') ? form.seal_number.trim() : null,
    })
    setBusy(false)
    if (error) { const f = friendlyError(error, labels); return fail(f.message, f.field) }
    setFerr(null); setForm(null); setMsg(t('missions.created')); reload()
  }

  /** Ville de départ ou d'arrivée modifiée : la carte et l'itinéraire du chauffeur suivent. */
  const relocate = async (id: string) => {
    const old = rows.find((m) => m.id === id)
    const { data: m } = await supabase.from('missions').select('origin, destination').eq('id', id).maybeSingle()
    if (!old || !m) return
    const patch: Record<string, number | null> = {}
    if (m.origin !== old.origin) { const g = await geocode(m.origin); patch.origin_lat = g?.lat ?? null; patch.origin_lng = g?.lng ?? null }
    if (m.destination !== old.destination) { const g = await geocode(m.destination); patch.dest_lat = g?.lat ?? null; patch.dest_lng = g?.lng ?? null }
    if (Object.keys(patch).length) { await supabase.from('missions').update(patch).eq('id', id); reload() }
  }

  const name = <T extends { id: string }>(list: T[], id: string | null, f: (x: T) => string) => { const x = list.find((y) => y.id === id); return x ? f(x) : '—' }

  return (
    <>
      <PageHead title={t('nav.missions')}>
        <button className="btn em" onClick={() => { setEst(null); setFerr(null); setForm({ ...empty }) }}>+ {t('missions.new')}</button>
      </PageHead>
      {msg && <p className="note">{msg}</p>}
      {q && <p><button className="btn ghost sm" onClick={() => setParams({})}>{t('dash.filter')} : <bdi>{params.get('q')}</bdi> ✕</button></p>}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.ref')}</th><th>{t('f.date')}</th><th>{t('f.client')}</th><th>{t('f.origin')}</th><th>{t('f.destination')}</th><th>{t('f.cargo')}</th><th>{t('f.vehicle')}</th><th>{t('f.driver')}</th><th className="num">{t('f.price')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {rows.filter((m) => !q || [m.ref, m.origin, m.destination, m.clients?.name].some((x) => x?.toLowerCase().includes(q))).map((m) => (
              <tr key={m.id}>
                <td data-l={t('f.ref')}><b>{m.ref}</b>{m.client_orders?.reference && <><br /><Link className="lnk note" to={`/orders/${m.order_id}`}>{m.client_orders.reference}</Link></>}</td><td data-l={t('f.date')}>{day(m.planned_at)}</td><td data-l={t('f.client')}>{m.clients?.name ?? '—'}</td>
                <td data-l={t('f.origin')}>{m.origin}</td><td data-l={t('f.destination')}>{m.destination}</td><td data-l={t('f.cargo')}>{[m.cargo, qtyText(m, t)].filter(Boolean).join(' · ')}{!!m.exit_controls?.length && <span className="tags">{m.exit_controls.map((x) => <span key={x} className="tag">{t(`exit.${x}`)}{x === 'sealed' && m.seal_number ? ` · ${m.seal_number}` : ''}</span>)}</span>}</td>
                <td data-l={t('f.vehicle')}><bdi dir="ltr">{name(vehicles, m.vehicle_id, (v) => v.plate)}</bdi></td><td data-l={t('f.driver')}>{name(drivers, m.driver_id, (d) => d.full_name)}</td>
                <td data-l={t('f.price')} className="num">{money(m.price)}</td><td data-l={t('f.status')}><Chip tone={m.status}>{t(`status.${m.status}`)}</Chip>{m.status === 'cancelled' && m.cancel_reason && <div className="note">{m.cancel_reason}</div>}</td>
                <td><span className="acts two"><button className="ib" title={t('docs.title')} aria-label={t('docs.title')} onClick={() => setDocs({ id: m.id, ref: m.ref })}><Icon name="docs" size={18} /></button>{m.status !== 'cancelled' && m.status !== 'delivered' ? <button className="ib" title={t('cancel.do')} aria-label={t('cancel.do')} onClick={() => setCancel(m)}><Icon name="ban" size={18} /></button> : <span className="ib slot" aria-hidden="true" />}<RowActions table="missions" id={m.id} label={m.ref} pending={pending} onEdit={() => setEdit({ ...m, clients: undefined, client_orders: undefined })} onChanged={() => { reload(); reloadPending() }} /></span></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={11}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>

      {cancel && <EntityForm table="missions" fields={MISSION_CANCEL_FIELDS} initial={{ id: cancel.id }} extra={{ status: 'cancelled' }} title={`${t('cancel.do')} · ${cancel.ref}`} onClose={() => setCancel(null)} onSaved={reload} />}
      {edit && <EntityForm table="missions" fields={MISSION_EDIT_FIELDS} initial={edit} title={t('crud.edit')} onClose={() => setEdit(null)} onSaved={() => { relocate(String(edit.id)); reload() }} />}
      {form && (
        <div className="ov" onClick={(e) => e.target === e.currentTarget && setForm(null)}>
          <form className="dlg" onSubmit={submit} noValidate ref={formRef}>
            <h2>{t('missions.new')}</h2>
            <div className="fg">
              
              <label className="w">{t('co.ref')}<input list="tufu-orders" value={form.order_ref} placeholder={t('co.typeRef')} onChange={(e) => pickOrder(e.target.value)} />
                <datalist id="tufu-orders">{orders.filter((o) => o.status !== 'cancelled').map((o) => <option key={o.id} value={o.reference}>{[o.clients?.name, o.label].filter(Boolean).join(' — ')}</option>)}</datalist>
                {form.order_ref && <small className={form.order_id ? 'pos' : 'note'}>{form.order_id ? t('co.linked') : t('co.unknown')}</small>}</label>
              <label>{t('f.client')}<select value={form.client_id} onChange={set('client_id')}><option value="">—</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label {...fp('origin')}>{t('f.origin')}<input required value={form.origin} onChange={set('origin')} />{fe('origin')}</label>
              <label {...fp('destination')}>{t('f.destination')}<input required value={form.destination} onChange={set('destination')} />{fe('destination')}</label>
              <label>{t('f.cargo')}<input value={form.cargo} onChange={set('cargo')} /></label>
              <div {...fp('quantity_value')}><span className="lbltxt">{t('f.quantity')}</span><div className="qty"><input type="number" min="0" step="any" inputMode="decimal" value={form.quantity_value} onChange={set('quantity_value')} aria-label={t('f.quantity')} /><select value={form.quantity_unit} onChange={set('quantity_unit')} aria-label={t('qty.unit')}>{QTY_UNITS.map((u) => <option key={u} value={u}>{t(`qty.${u}`)}</option>)}</select></div>{fe('quantity_value')}</div>
              <label>{t('f.vehicle')}<select value={form.vehicle_id} onChange={set('vehicle_id')}><option value="">—</option>{vehicles.filter((v) => v.status !== 'maintenance').map((v) => <option key={v.id} value={v.id}>{v.plate}</option>)}</select></label>
              <label>{t('f.driver')}<select value={form.driver_id} onChange={set('driver_id')}><option value="">—</option>{drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}</select></label>
              <label {...fp('price')}>{t('f.price')}<input type="number" min="0" inputMode="numeric" required value={form.price} onChange={set('price')} />{fe('price')}</label>
              <div className="w lbl">{t('exit.title')}<ExitPicker options={EXIT_CONTROLS} value={form.exit_controls} onChange={(x) => setForm((f) => f && { ...f, exit_controls: x })} label={(o) => t(`exit.${o}`)} /></div>
              {form.exit_controls.includes('sealed') && <label {...fp('seal_number', true)}>{t('exit.sealNo')}<input required value={form.seal_number} placeholder={t('exit.sealHint')} onChange={set('seal_number')} />{fe('seal_number')}</label>}
              <label className="w">{t('f.note')}<textarea rows={2} value={form.notes} onChange={set('notes')} /></label>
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
            {ferr && <p className="errbox" role="alert">{ferr.message}</p>}
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => setForm(null)}>{t('common.cancel')}</button>
              <button className="btn em" disabled={busy}>{busy ? t('common.loading') : t('common.save')}</button>
            </div>
          </form>
        </div>
      )}
      {docs && <MissionDocsDialog missionId={docs.id} title={docs.ref} onClose={() => setDocs(null)} />}
    </>
  )
}
