import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/data'
import { day, money, dateTime } from '../lib/i18n'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { CLIENT_FIELDS } from '../lib/entities'
import type { Invoice } from '../lib/types'
import { sendReminder } from '../lib/reminders'
import { useProfile } from '../lib/session'
import { useSettings } from '../lib/settings'
import InvoiceDialog from '../components/InvoiceDialog'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import { isOutstanding, kindKey } from '../lib/invoiceKind'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'

export interface ClientRow { id: string; name: string; ice: string | null; contact_name: string | null; email: string | null; phone: string | null; whatsapp: boolean; city: string | null; payment_terms_days: number; reminders_enabled: boolean; reminder_channel: string; language: string; notes: string | null }

export default function Clients() {
  const { id } = useParams()
  const owner = useProfile().role === 'owner' // factures : propriétaire seul
  const { t } = useTranslation()
  const clients = useTable<ClientRow>('clients', '*', 'name')
  const invoices = useTable<Invoice>('invoices', '*', 'issued_at').rows
  const { pending, reloadPending } = usePending('clients')
  const [form, setForm] = useState<Record<string, unknown> | null>(null)
  const list = usePaged(clients.rows, (c) => [c.name, c.contact_name, c.email, c.phone, c.city, c.ice])
  if (id) return <ClientDetail id={id} clients={clients.rows} invoices={invoices} pending={pending} onChanged={() => { clients.reload(); reloadPending() }} onEdit={(c) => setForm(c as unknown as Record<string, unknown>)} form={form} setForm={setForm} reload={clients.reload} />
  const open = (c: string) => invoices.filter((i) => i.client_id === c && isOutstanding(i))
  return (
    <>
      <PageHead title={t('nav.clients')}>
        <button className="btn em" onClick={() => setForm({ reminders_enabled: true, reminder_channel: 'email', language: 'fr', payment_terms_days: 30, whatsapp: false })}><Icon name="plus" size={18} /> {t('cl.new')}</button>
      </PageHead>
      {list.tools}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.client')}</th><th>{t('cl.contact')}</th><th>{t('cl.city')}</th>{owner && <><th className="num">{t('cl.outstanding')}</th><th className="num">{t('cl.overdue')}</th></>}<th>{t('cl.reminders')}</th><th /></tr></thead>
          <tbody>
            {list.view.map((c) => {
              const o = open(c.id)
              return (
                <tr key={c.id}>
                  <td data-l={t('f.client')}><Link className="lnk" to={`/clients/${c.id}`}><b>{c.name}</b></Link></td>
                  <td data-l={t('cl.contact')}>{c.contact_name ?? '—'}<br /><small className="note" dir="ltr">{c.email}</small></td>
                  <td data-l={t('cl.city')}>{c.city ?? '—'}</td>
                  {owner && <><td data-l={t('cl.outstanding')} className="num">{money(o.reduce((s, i) => s + Number(i.amount_ttc), 0))}</td>
                  <td data-l={t('cl.overdue')} className="num">{o.filter((i) => i.status === 'overdue').length}</td></>}
                  <td data-l={t('cl.reminders')}>{c.reminders_enabled ? <Chip tone="ok">{t(`ch.${c.reminder_channel}`)}</Chip> : <Chip tone="planned">{t('crud.no')}</Chip>}</td>
                  <td><RowActions table="clients" id={c.id} label={c.name} pending={pending} onEdit={() => setForm(c as unknown as Record<string, unknown>)} onChanged={() => { clients.reload(); reloadPending() }} /></td>
                </tr>
              )
            })}
            {!list.view.length && <tr><td colSpan={7}>{list.none}</td></tr>}
          </tbody>
        </table>
      </div>
      {list.pager}
      {form && <EntityForm table="clients" fields={CLIENT_FIELDS} initial={form} title={form.id ? t('crud.edit') : t('cl.new')} onClose={() => setForm(null)} onSaved={clients.reload} />}
    </>
  )
}

function ClientDetail({ id, clients, invoices, pending, onChanged, onEdit, form, setForm, reload }: {
  id: string; clients: ClientRow[]; invoices: Invoice[]; pending: Set<string>; onChanged: () => void; onEdit: (c: ClientRow) => void
  form: Record<string, unknown> | null; setForm: (f: Record<string, unknown> | null) => void; reload: () => void
}) {
  const { t } = useTranslation()
  const owner = useProfile().role === 'owner'
  const [log, setLog] = useState<{ id: string; created_at: string; channel: string; step: string; status: string; invoice_id: string; error: string | null }[]>([])
  const [msg, setMsg] = useState('')
  const loadLog = () => supabase.from('reminder_log').select('*').eq('client_id', id).order('created_at', { ascending: false }).then(({ data }) => setLog(data ?? []))
  useEffect(() => { loadLog() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  const inv = invoices.filter((i) => i.client_id === id)
  const paged = usePaged(inv, null, '', { of: (i) => i.status, keys: ['draft', 'sent', 'overdue', 'paid', 'cancelled'], label: (k) => t(`inv.${k}`) }), logs = usePaged(log, null), { settings } = useSettings()
  const [show, setShow] = useState('')
  const c = clients.find((x) => x.id === id)
  if (!c) return <p className="note">{t('common.loading')}</p>
  const open = inv.filter(isOutstanding)
  const remind = async (invoiceId: string) => {
    setMsg(await sendReminder(invoiceId, t)); loadLog()
  }
  return (
    <>
      <Link to="/clients" className="back"><Icon name="back" size={18} /> {t('cl.back')}</Link>
      <PageHead title={c.name} sub={c.ice ? `ICE ${c.ice}` : undefined}>
        <RowActions table="clients" id={c.id} label={c.name} pending={pending} onEdit={() => onEdit(c)} onChanged={onChanged} />
      </PageHead>
      {msg && <p className="note">{msg}</p>}
      {owner && <div className="kpis">
        <div className="kpi al"><b>{money(open.reduce((s, i) => s + Number(i.amount_ttc), 0))}</b><span>{t('cl.outstanding')}</span></div>
        <div className="kpi"><b>{inv.length}</b><span>{t('nav.billing')}</span></div>
        <div className="kpi"><b>{open.filter((i) => i.status === 'overdue').length}</b><span>{t('cl.overdue')}</span></div>
      </div>}
      <div className="kv">
        <div><span>{t('cl.contact')}</span><b>{c.contact_name ?? '—'}</b></div>
        <div><span>{t('s.email')}</span><b dir="ltr">{c.email ?? '—'}</b></div>
        <div><span>{t('f.phone')}</span><b dir="ltr">{c.phone ?? '—'}{c.whatsapp ? ' · WhatsApp' : ''}</b></div>
        <div><span>{t('cl.terms')}</span><b>{c.payment_terms_days}</b></div>
        <div><span>{t('cl.reminders')}</span>{c.reminders_enabled ? <Chip tone="ok">{t(`ch.${c.reminder_channel}`)}</Chip> : <Chip tone="planned">{t('crud.no')}</Chip>}</div>
        <div><span>{t('cl.language')}</span><b>{c.language.toUpperCase()}</b></div>
      </div>
      {owner && <><div className="card scroll" style={{ marginTop: 16 }}>
        <h2>{t('nav.billing')}</h2>
        {paged.tools}
        <table className="stack">
          <thead><tr><th>{t('f.invoice')}</th><th className="num">{t('f.ttc')}</th><th>{t('f.due')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {paged.view.map((i) => (
              <tr key={i.id}>
                <td data-l={t('f.invoice')}><button className="lnk" onClick={() => setShow(i.id)}><b dir="ltr">{i.number}</b></button>{kindKey(i) && <div className="note">{t(kindKey(i))}</div>}</td><td data-l={t('f.ttc')} className="num">{money(i.amount_ttc)}</td>
                <td data-l={t('f.due')}>{day(i.due_at)}</td><td data-l={t('f.status')}><Chip tone={i.status === 'paid' ? 'ok' : i.status === 'overdue' ? 'bad' : i.status === 'sent' ? 'warn' : 'planned'}>{t(`inv.${i.status}`)}</Chip></td>
                <td>{isOutstanding(i) && <button className="btn ghost sm" onClick={() => remind(i.id)}>{t('cl.remindNow')}</button>}</td>
              </tr>
            ))}
            {!inv.length && <tr><td colSpan={5}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
        {paged.pager}
      </div>
      <div className="card scroll" style={{ marginTop: 16 }}>
        <h2>{t('cl.history')}</h2>
        <table className="stack"><tbody>
          {logs.view.map((r) => <tr key={r.id}><td>{dateTime(r.created_at)}</td><td dir="ltr">{inv.find((i) => i.id === r.invoice_id)?.number}</td><td>{t(`ch.${r.channel}`)}</td><td><Chip tone={r.status === 'sent' ? 'ok' : 'bad'}>{r.status === 'sent' ? t('cl.reminderSent') : r.error ?? r.status}</Chip></td></tr>)}
          {!log.length && <tr><td>{t('common.empty')}</td></tr>}
        </tbody></table>
        {logs.pager}
      </div></>}
      {show && settings && <InvoiceDialog id={show} settings={settings} onClose={() => setShow('')} />}
      {form && <EntityForm table="clients" fields={CLIENT_FIELDS} initial={form} title={t('crud.edit')} onClose={() => setForm(null)} onSaved={reload} />}
    </>
  )
}
