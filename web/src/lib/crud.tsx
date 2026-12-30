import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from './supabase'
import { useProfile } from './session'
import { useTable } from './data'
import Icon from '../components/Icon'
import { friendlyError, focusField } from './errors'
import { checkValue, clean, example, type Check } from './validate'
import PlaceInput from '../components/PlaceInput'
import MissionPicker from '../components/MissionPicker'

export type FieldType = 'text' | 'number' | 'date' | 'select' | 'bool' | 'textarea' | 'vehicle' | 'driver' | 'client' | 'subcontractor' | 'order' | 'multi' | 'place' | 'city' | 'missions' | 'station'
export interface FieldDef { key: string; type: FieldType; label: string; required?: boolean; options?: string[]; optionLabel?: (v: string) => string; wide?: boolean; check?: Check; /** préfixe des colonnes de coordonnées (origin → origin_lat, origin_lng) */ geo?: string; showIf?: (row: Record<string, unknown>) => boolean }
type Row = Record<string, unknown> & { id?: string }

/** Formulaire générique d'ajout / modification d'une ligne (dans une fenêtre). */
export function EntityForm({ table, fields, initial, title, onClose, onSaved, extra }: {
  table: string; fields: FieldDef[]; initial: Row; title: string; extra?: Row; onClose: () => void; /** reçoit l'identifiant d'une ligne ajoutée */ onSaved: (id?: string) => void
}) {
  const { t } = useTranslation()
  const [row, setRow] = useState<Row>(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const formRef = useRef<HTMLFormElement>(null)
  const labels = Object.fromEntries(fields.map((f) => [f.key, t(f.label)]))
  const fail = (message: string, field?: string) => { setError(message); setErrs(field ? { [field]: message } : {}); focusField(formRef.current, field) }
  const vehicles = useTable<{ id: string; plate: string }>('vehicles', 'id,plate', 'plate').rows
  const drivers = useTable<{ id: string; full_name: string }>('drivers', 'id,full_name', 'full_name').rows
  const clients = useTable<{ id: string; name: string }>('clients', 'id,name', 'name').rows
  const subs = useTable<{ id: string; name: string }>('subcontractors', 'id,name', 'name').rows
  const orders = useTable<{ id: string; reference: string; label: string | null; client_id: string | null; status: string; price: number; notes: string | null }>('client_orders', 'id,reference,label,client_id,status,price,notes', 'reference').rows

  const set = (k: string, v: unknown) => { setRow((r) => ({ ...r, [k]: v })); if (errs[k]) { setErrs(({ [k]: _, ...rest }) => rest); setError('') } }
  const shown = (f: FieldDef) => !f.showIf || f.showIf(row)
  const isEmpty = (f: FieldDef) => row[f.key] === '' || row[f.key] == null || (Array.isArray(row[f.key]) && !(row[f.key] as unknown[]).length) || (typeof row[f.key] === 'string' && !(row[f.key] as string).trim())
  /** Erreur du champ. Une ancienne valeur que l'on ne touche pas n'empêche pas d'enregistrer le reste. */
  const problem = (f: FieldDef) => (f.required && isEmpty(f) ? t('err.requiredField', { field: t(f.label) }) : row.id && row[f.key] === initial[f.key] ? '' : checkValue(f.check, f.type, row[f.key], t(f.label)))
  const blur = (f: FieldDef) => { const m = isEmpty(f) ? '' : problem(f); if (m) setErrs((e) => ({ ...e, [f.key]: m })) }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const wrong = fields.filter(shown).map((f) => [f.key, problem(f)] as const).filter(([, m]) => m)
    if (wrong.length) { setErrs(Object.fromEntries(wrong)); setError(wrong.length === 1 ? wrong[0][1] : t('chk.several', { n: wrong.length })); focusField(formRef.current, wrong[0][0]); return }
    const payload: Row = {}
    fields.forEach((f) => {
      if (f.type === 'missions') return
      let v = !shown(f) ? null : clean(f.check, row[f.key])
      // Liste sans choix vide : la valeur affichée est bien celle enregistrée
      if (f.type === 'select' && (v == null || v === '') && f.options?.length && !f.options.includes('') && (!f.showIf || f.showIf(row))) v = f.options[0]
      payload[f.key] = v === '' || v === undefined ? null : f.type === 'number' ? Number(v) : typeof v === 'string' ? v.trim() : v
      if (f.geo) { payload[`${f.geo}_lat`] = row[`${f.geo}_lat`] ?? null; payload[`${f.geo}_lng`] = row[`${f.geo}_lng`] ?? null }
    })
    const picker = fields.some((f) => f.type === 'missions') ? (row.missions as string[] | undefined) : undefined
    delete payload.missions
    const { missions: _m, ...first } = { ...initial, ...payload } as Row
    const q = row.id ? supabase.from(table).update({ ...payload, ...extra }).eq('id', row.id) : supabase.from(table).insert(first).select('id').single()
    setBusy(true)
    const { data: made, error } = await q
    if (!error && picker) {
      const id = row.id ?? (made as { id: string } | null)?.id
      const { error: e2 } = await supabase.rpc('set_invoice_missions', { inv: id, ids: picker })
      // La facture existe déjà : on reste dessus pour corriger, sans en créer une deuxième
      if (e2) { setBusy(false); setRow((r) => ({ ...r, id })); onSaved(); fail(friendlyError(e2).message, 'missions'); return }
    }
    setBusy(false)
    if (error) { const f = friendlyError(error, labels); fail(f.message, f.field); return }
    onSaved((made as { id: string } | null)?.id); onClose()
  }

  const lookup = (ty: FieldType): [string, string][] =>
    ty === 'vehicle' ? vehicles.map((x) => [x.id, x.plate])
      : ty === 'driver' ? drivers.map((x) => [x.id, x.full_name])
      : ty === 'client' ? clients.map((x) => [x.id, x.name])
      : ty === 'order' ? orders.filter((o) => o.id === row.order_id || (o.status !== 'cancelled' && (!row.client_id || !o.client_id || o.client_id === row.client_id))).map((o) => [o.id, o.label ? `${o.reference} — ${o.label}` : o.reference] as [string, string])
      : subs.map((x) => [x.id, x.name])

  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="dlg" onSubmit={submit} noValidate ref={formRef}>
        <h2>{title}</h2>
        <div className="fg">
          {fields.filter((f) => !f.showIf || f.showIf(row)).map((f) => {
            const v = row[f.key] ?? '', bad = errs[f.key]
            let input
            if (f.type === 'select') input = (
              <select value={String(v)} required={f.required} onChange={(e) => set(f.key, e.target.value)}>
                {[...f.options!, ...(v && !f.options!.includes(String(v)) ? [String(v)] : [])].map((o) => <option key={o} value={o}>{f.optionLabel ? f.optionLabel(o) : o}</option>)}
              </select>
            )
            else if (f.type === 'bool') input = (
              <select value={v ? '1' : '0'} onChange={(e) => set(f.key, e.target.value === '1')}>
                <option value="0">{t('crud.no')}</option><option value="1">{t('crud.yes')}</option>
              </select>
            )
            else if (['vehicle', 'driver', 'client', 'subcontractor', 'order'].includes(f.type)) input = (
              <select value={String(v)} required={f.required} onChange={(e) => {
                set(f.key, e.target.value)
                // choisir un ordre de transport renseigne son client
                if (f.type === 'order') { const o = orders.find((x) => x.id === e.target.value); if (o) { if (o.client_id) set('client_id', o.client_id); if (fields.some((x) => x.key === 'price') && Number(o.price) > 0) set('price', o.price); if (fields.some((x) => x.key === 'amount_ht') && Number(o.price) > 0 && !Number(row.amount_ht)) set('amount_ht', o.price); if (fields.some((x) => x.key === 'notes') && o.notes && !row.notes) set('notes', o.notes) } }
              }}>
                <option value="">—</option>
                {lookup(f.type).map(([id, l]) => <option key={id} value={id}>{l}</option>)}
              </select>
            )
            else if (f.type === 'multi') { const cur = Array.isArray(v) ? (v as string[]) : []; input = <ExitPicker options={f.options!} label={f.optionLabel} value={cur} onChange={(x) => set(f.key, x)} /> }
            else if (f.type === 'textarea') input = <textarea maxLength={400} required={f.required} value={String(v)} onChange={(e) => set(f.key, e.target.value)} />
            else if (f.type === 'place' || f.type === 'city') input = <PlaceInput citiesOnly={f.type === 'city'} required={f.required} invalid={!!bad} value={String(v)} onBlur={() => blur(f)}
              onChange={(x, p) => { set(f.key, x); if (f.geo) { set(`${f.geo}_lat`, p?.lat ?? null); set(`${f.geo}_lng`, p?.lng ?? null) } }} />
            else if (f.type === 'missions') input = <MissionPicker invoiceId={row.id} clientId={row.client_id as string | null} orderId={row.order_id as string | null} value={row.missions as string[] | undefined}
              onLoad={(ids) => setRow((r) => ({ ...r, missions: ids }))} onChange={(ids, sum) => { set('missions', ids); if (ids.length) set('amount_ht', sum) }} />
            else if (f.type === 'station') input = <StationInput value={String(v)} onChange={(x, p) => { set(f.key, x); if (p) set('price_per_liter', p) }} />
            else input = (
              <input type={f.type} required={f.required} value={String(v)} placeholder={example(f.check)} maxLength={f.type === 'text' ? 160 : undefined} aria-invalid={bad ? true : undefined} onBlur={() => blur(f)}
                dir={f.check && f.check !== 'pct' && f.type === 'text' ? 'ltr' : undefined} step={f.type === 'number' ? 'any' : undefined}
                min={f.type === 'number' ? 0 : undefined} inputMode={f.type === 'number' ? 'decimal' : undefined}
                onChange={(e) => set(f.key, e.target.value)} />
            )
            const cls = `${f.wide || f.type === 'textarea' ? 'w' : ''}${bad ? ' bad' : ''}`
            if (f.type === 'multi' || f.type === 'missions') return <div key={f.key} data-field={f.key} className={`w lbl${bad ? ' bad' : ''}`}>{t(f.label)}{input}{bad && <small className="ferr">{bad}</small>}</div>
            return <label key={f.key} data-field={f.key} className={cls}>{t(f.label)}{input}{bad && <small className="ferr">{bad}</small>}</label>
          })}
        </div>
        {error && <p className="errbox" role="alert">{error}</p>}
        <div className="row">
          <button type="button" className="btn ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button className="btn em" disabled={busy}>{t('common.save')}</button>
        </div>
      </form>
    </div>
  )
}

/** Nom de station avec les stations enregistrées en suggestion ; choisir l'une d'elles reprend son prix. */
function StationInput({ value, onChange }: { value: string; onChange: (v: string, price?: number) => void }) {
  const list = useTable<{ id: string; name: string; price_per_liter: number | null }>('fuel_stations', 'id,name,price_per_liter', 'name').rows
  return <><input type="text" list="tufu-stations" maxLength={160} value={value} onChange={(e) => onChange(e.target.value, list.find((s) => s.name === e.target.value)?.price_per_liter ?? undefined)} /><datalist id="tufu-stations">{list.map((s) => <option key={s.id} value={s.name} />)}</datalist></>
}

/** Ids des lignes d'une table qui ont une demande de suppression en attente. */
export function usePending(table: string) {
  const [ids, setIds] = useState<Set<string>>(new Set())
  const reload = useCallback(async () => {
    const { data } = await supabase.from('deletion_requests').select('record_id').eq('table_name', table).eq('status', 'pending')
    setIds(new Set((data ?? []).map((r: { record_id: string }) => r.record_id)))
  }, [table])
  useEffect(() => { reload() }, [reload])
  return { pending: ids, reloadPending: reload }
}

/** Boutons Modifier / Supprimer. Le propriétaire supprime ; l'opérateur envoie une demande. */
export function RowActions({ table, id, label, pending, onEdit, onChanged }: {
  table: string; id: string; label: string; pending: Set<string>; onEdit: () => void; onChanged: () => void
}) {
  const { t } = useTranslation()
  const me = useProfile()
  const owner = me.role === 'owner'
  const [ask, setAsk] = useState(false)
  const [reason, setReason] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState('')
  const close = () => { setAsk(false); setReason(''); setErr(''); setDone('') }
  const confirmDel = async (e: FormEvent) => {
    e.preventDefault()
    const { error } = owner
      ? await supabase.from(table).delete().eq('id', id)
      : await supabase.from('deletion_requests').insert({ table_name: table, record_id: id, label, reason: reason.trim() || null, company_id: me.company_id })
    if (error) { setErr(friendlyError(error).message); return }
    onChanged()
    if (owner) close(); else setDone(t('crud.requested'))
  }
  return (
    <span className="acts">
      <button className="ib" onClick={onEdit} aria-label={t('crud.edit')} title={t('crud.edit')}><Icon name="edit" size={18} /></button>
      {pending.has(id)
        ? <span className="ib slot-pending" title={t('crud.pending')} aria-label={t('crud.pending')}><Icon name="requests" size={18} /></span>
        : <button className="ib del" onClick={() => setAsk(true)} aria-label={owner ? t('crud.delete') : t('crud.requestDelete')} title={owner ? t('crud.delete') : t('crud.requestDelete')}><Icon name="trash" size={18} /></button>}
      {ask && (
        <div className="ov" onClick={(e) => e.target === e.currentTarget && close()}>
          <form className="dlg sm" onSubmit={confirmDel}>
            <h2>{owner ? t('crud.delete') : t('crud.requestDelete')}</h2>
            {done ? <p>{done}</p> : owner ? <p>{t('crud.deleteConfirm', { label })}</p> : (
              <label className="w">{t('crud.reasonPrompt', { label })}<textarea rows={3} maxLength={400} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus /></label>
            )}
            {err && <p className="err">{err}</p>}
            <div className="row">
              {done ? <button type="button" className="btn em" onClick={close}>{t('common.close')}</button> : <>
                <button type="button" className="btn ghost" onClick={close}>{t('common.cancel')}</button>
                <button className={`btn ${owner ? 'danger' : 'em'}`}>{owner ? t('crud.delete') : t('crud.send')}</button>
              </>}
            </div>
          </form>
        </div>
      )}
    </span>
  )
}

/** Cases à cocher, avec un raccourci « les quatre » (toutes les options). */
export function ExitPicker({ options, value, onChange, label }: { options: string[]; value: string[]; onChange: (v: string[]) => void; label?: (o: string) => string }) {
  const { t } = useTranslation()
  const all = options.every((o) => value.includes(o))
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((x) => x !== o) : options.filter((x) => x === o || value.includes(x)))
  return (
    <div className="checks">
      {options.map((o) => <label key={o} className={value.includes(o) ? 'on' : ''}><input type="checkbox" checked={value.includes(o)} onChange={() => toggle(o)} />{label ? label(o) : o}</label>)}
      <label className={all ? 'on' : ''}><input type="checkbox" checked={all} onChange={() => onChange(all ? [] : [...options])} />{t('exit.all')}</label>
    </div>
  )
}
