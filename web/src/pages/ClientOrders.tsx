import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useProfile } from '../lib/session'
import { supabase } from '../lib/supabase'
import { invoiceDraft, useSettings } from '../lib/settings'
import { useTable } from '../lib/data'
import { day, money } from '../lib/i18n'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { CLIENT_ORDER_FIELDS, INVOICE_FIELDS } from '../lib/entities'
import type { ClientOrder, Invoice, Mission } from '../lib/types'
import InvoiceDialog from '../components/InvoiceDialog'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import { invoicedSign } from '../lib/invoiceKind'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'

const tone = (s: string) => (s === 'done' ? 'delivered' : s === 'cancelled' ? 'cancelled' : s === 'in_progress' ? 'en_route' : 'planned')

/** Ordres de transport : la référence donnée par le client regroupe ses missions et ses factures. */
export default function ClientOrders() {
  const { id } = useParams()
  return id ? <OrderDetail id={id} /> : <OrderList />
}

function OrderList() {
  const { t } = useTranslation()
  const owner = useProfile().role === 'owner'
  const nav = useNavigate()
  const { rows, reload } = useTable<ClientOrder>('client_orders', '*, clients(name)', 'order_date')
  const { pending, reloadPending } = usePending('client_orders')
  const [stats, setStats] = useState<Record<string, { missions: number; done: number; amount: number; invoiced: number }>>({})
  const [q, setQ] = useState('')
  const [st, setSt] = useState('')
  const [form, setForm] = useState<Record<string, unknown> | null>(null)

  useEffect(() => {
    (async () => {
      const [{ data: ms }, { data: inv }] = await Promise.all([
        supabase.from('missions').select('order_id, price, status').not('order_id', 'is', null),
        supabase.from('invoices').select('order_id, amount_ttc, status, kind').not('order_id', 'is', null),
      ])
      const s: typeof stats = {}
      const g = (k: string) => (s[k] ??= { missions: 0, done: 0, amount: 0, invoiced: 0 })
      for (const m of ms ?? []) { const x = g(m.order_id); x.missions++; if (m.status === 'delivered') x.done++; if (m.status !== 'cancelled') x.amount += Number(m.price) }
      for (const i of inv ?? []) g(i.order_id).invoiced += invoicedSign(i) * Number(i.amount_ttc)
      setStats(s)
    })()
  }, [rows])

  const list = useMemo(() => {
    const n = q.trim().toLowerCase()
    return rows.filter((o) => (!st || o.status === st) && (!n || [o.reference, o.label, o.clients?.name].some((x) => x?.toLowerCase().includes(n))))
  }, [rows, q, st])

  const paged = usePaged(list, null)
  return (
    <>
      <PageHead title={t('nav.orders')} sub={t('co.sub')}>
        <button className="btn em" onClick={() => setForm({ status: 'open', order_date: new Date().toISOString().slice(0, 10) })}><Icon name="plus" size={18} /> {t('co.new')}</button>
      </PageHead>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="sbar">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('co.search')} aria-label={t('co.search')} />
          <select value={st} onChange={(e) => setSt(e.target.value)} aria-label={t('f.status')}>
            <option value="">{t('co.allStatus')} ({rows.length})</option>
            {['open', 'in_progress', 'done', 'cancelled'].map((s) => <option key={s} value={s}>{t(`co.st.${s}`)} ({rows.filter((o) => o.status === s).length})</option>)}
          </select>
        </div>
      </div>
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('co.refShort')}</th><th>{t('co.label')}</th><th>{t('f.client')}</th><th>{t('f.date')}</th><th className="num">{t('nav.missions')}</th><th className="num">{t('co.price')}</th>{owner && <th className="num">{t('co.invoiced')}</th>}<th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {paged.view.map((o) => {
              const s = stats[o.id] ?? { missions: 0, done: 0, amount: 0, invoiced: 0 }
              return (
                <tr key={o.id}>
                  <td data-l={t('co.refShort')}><Link className="lnk" to={`/orders/${o.id}`}><b dir="ltr">{o.reference}</b></Link></td>
                  <td data-l={t('co.label')}>{o.label ?? '—'}</td>
                  <td data-l={t('f.client')}>{o.clients?.name ?? '—'}</td>
                  <td data-l={t('f.date')}>{day(o.order_date)}</td>
                  <td data-l={t('nav.missions')} className="num">{s.done}/{s.missions}</td>
                  <td data-l={t('co.price')} className="num">{money(Number(o.price) || s.amount)}</td>
                  {owner && <td data-l={t('co.invoiced')} className="num">{money(s.invoiced)}</td>}
                  <td data-l={t('f.status')}><Chip tone={tone(o.status)}>{t(`co.st.${o.status}`)}</Chip></td>
                  <td><RowActions table="client_orders" id={o.id} label={o.reference} pending={pending} onEdit={() => setForm({ ...o, clients: undefined })} onChanged={() => { reload(); reloadPending() }} /></td>
                </tr>
              )
            })}
            {!list.length && <tr><td colSpan={9}>{q ? t('co.noMatch') : t('co.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
      {paged.pager}
      {form && <EntityForm table="client_orders" fields={CLIENT_ORDER_FIELDS} initial={form} title={form.id ? t('crud.edit') : t('co.new')} onClose={() => setForm(null)} onSaved={reload} />}
      {list.length === 1 && q && <p className="note">{t('co.enterHint')} <button className="lnk" onClick={() => nav(`/orders/${list[0].id}`)}>{list[0].reference} ›</button></p>}
    </>
  )
}

function OrderDetail({ id }: { id: string }) {
  const { t } = useTranslation()
  const nav = useNavigate()
  const isOwner = useProfile().role === 'owner'
  const { settings, reload: reloadSettings } = useSettings()
  const [o, setO] = useState<ClientOrder | null>(null)
  const [missions, setMissions] = useState<Mission[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [edit, setEdit] = useState(false)
  const [inv, setInv] = useState<Record<string, unknown> | null>(null)
  const ml = usePaged(missions, null, '', { of: (m) => m.status, keys: ['planned', 'en_route', 'paused', 'delivered', 'cancelled'], label: (k) => t(`status.${k}`) })
  const il = usePaged(invoices, null, '', { of: (i) => i.status, keys: ['draft', 'sent', 'overdue', 'paid', 'cancelled'], label: (k) => t(`inv.${k}`) })
  const [show, setShow] = useState('')
  const load = async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('client_orders').select('*, clients(name)').eq('id', id).maybeSingle(),
      supabase.from('missions').select('*, clients(name)').eq('order_id', id).order('planned_at'),
      supabase.from('invoices').select('*, clients(name)').eq('order_id', id).order('issued_at'),
    ])
    setO(a.data as ClientOrder | null); setMissions((b.data ?? []) as Mission[]); setInvoices((c.data ?? []) as Invoice[])
  }
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!o) return <p className="note">{t('common.loading')}</p>
  const total = missions.filter((m) => m.status !== 'cancelled').reduce((s, m) => s + Number(m.price), 0)
  const base = Number(o.price) || total
  const invoiced = invoices.reduce((s, i) => s + invoicedSign(i) * Number(i.amount_ht), 0)
  const paid = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + invoicedSign(i) * Number(i.amount_ttc), 0)
  const newInvoice = () => setInv({ ...invoiceDraft(settings), order_id: o.id, client_id: o.client_id, amount_ht: Math.max(0, base - invoiced) || '' })
  return (
    <>
      <Link to="/orders" className="back"><Icon name="back" size={18} /> {t('nav.orders')}</Link>
      <PageHead title={o.reference} sub={[o.clients?.name, o.label, day(o.order_date)].filter(Boolean).join(' · ')}>
        <button className="btn ghost" onClick={() => setEdit(true)}><Icon name="edit" size={18} /> {t('crud.edit')}</button>
        <button className="btn em" onClick={() => nav(`/missions?order=${o.id}`)}><Icon name="plus" size={18} /> {t('co.addMission')}</button>
        {isOwner && <button className="btn" onClick={newInvoice}><Icon name="billing" size={18} /> {t('co.addInvoice')}</button>}
      </PageHead>
      <div className="kpis">
        <div className="kpi"><b>{t(`co.st.${o.status}`)}</b><span>{t('f.status')}</span></div>
        <div className="kpi"><b>{missions.filter((m) => m.status === 'delivered').length}/{missions.length}</b><span>{t('co.delivered')}</span></div>
        <div className="kpi"><b>{money(base)}</b><span>{t('co.price')}</span></div>
        {isOwner && <div className={`kpi${base > invoiced ? ' al' : ''}`}><b>{money(Math.max(0, base - invoiced))}</b><span>{t('co.toInvoice')}</span></div>}
        {isOwner && <div className="kpi hi"><b>{money(paid)}</b><span>{t('co.paid')}</span></div>}
      </div>
      {o.notes && <p className="card note">{o.notes}</p>}
      <div className="g2" style={{ marginTop: 12 }}>
        <div className="card scroll"><h2>{t('nav.missions')}</h2>{ml.tools}
          <table className="stack"><tbody>
            {ml.view.map((m) => <tr key={m.id}><td data-l={t('f.ref')}><b>{m.ref}</b></td><td data-l={t('f.date')}>{day(m.planned_at)}</td><td data-l={t('f.origin')}>{m.origin} → {m.destination}</td><td data-l={t('f.price')} className="num">{money(m.price)}</td><td data-l={t('f.status')}><Chip tone={m.status}>{t(`status.${m.status}`)}</Chip></td></tr>)}
            {!missions.length && <tr><td>{t('co.noMissions')}</td></tr>}
          </tbody></table>
          {ml.pager}
        </div>
        {isOwner && <div className="card scroll"><h2>{t('nav.billing')}</h2>
          <table className="stack"><tbody>
            {il.view.map((i) => <tr key={i.id}><td data-l={t('f.invoice')}><button className="lnk" onClick={() => setShow(i.id)}><b dir="ltr">{i.number}</b></button></td><td data-l={t('f.date')}>{day(i.issued_at)}</td><td data-l={t('f.ttc')} className="num">{money(i.amount_ttc)}</td><td data-l={t('f.status')}><Chip tone={i.status === 'paid' ? 'ok' : i.status === 'overdue' ? 'bad' : 'warn'}>{t(`inv.${i.status}`)}</Chip></td></tr>)}
            {!invoices.length && <tr><td>{t('co.noInvoices')}</td></tr>}
          </tbody></table>
          {il.pager}
        </div>}
      </div>
      {show && settings && <InvoiceDialog id={show} settings={settings} onClose={() => setShow('')} />}
      {edit && <EntityForm table="client_orders" fields={CLIENT_ORDER_FIELDS} initial={{ ...o, clients: undefined }} title={t('crud.edit')} onClose={() => setEdit(false)} onSaved={load} />}
      {inv && <EntityForm table="invoices" fields={INVOICE_FIELDS} initial={inv} title={t('inv.new')} onClose={() => setInv(null)} onSaved={() => { load(); reloadSettings() }} />}
    </>
  )
}
