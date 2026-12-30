import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/data'
import { day, money } from '../lib/i18n'
import { invoiceDraft, nextInvoiceNumber, useSettings } from '../lib/settings'
import { sendReminder } from '../lib/reminders'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { INVOICE_FIELDS } from '../lib/entities'
import { useProfile } from '../lib/session'
import type { Invoice } from '../lib/types'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import { isInvoice, isOutstanding, kindKey } from '../lib/invoiceKind'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'
import InvoiceDialog from '../components/InvoiceDialog'
import { downloadInvoicePdf } from '../lib/invoicePdf'
import { friendlyError } from '../lib/errors'

export default function Billing() {
  const { t } = useTranslation()
  const me = useProfile()
  const owner = me.role === 'owner'
  const { rows, reload } = useTable<Invoice>('invoices', '*, clients(name), client_orders(reference)', 'issued_at')
  const { settings, reload: reloadSettings } = useSettings()
  const { pending, reloadPending } = usePending('invoices')
  const [form, setForm] = useState<Record<string, unknown> | null>(null)
  const [msg, setMsg] = useState('')
  const [paid, setPaid] = useState<Invoice | null>(null)
  const [pdfBusy, setPdfBusy] = useState('')
  const pdf = async (id: string) => {
    if (!settings) return
    setPdfBusy(id)
    try { await downloadInvoicePdf(id, settings) } catch (e) { console.error('pdf', e); setMsg(friendlyError(e as { message?: string }).message) }
    setPdfBusy('')
  }

  const newInvoice = () => setForm({ ...invoiceDraft(settings), company_id: me.company_id })
  const [sending, setSending] = useState('')
  /** Envoie vraiment la relance au client (email ou WhatsApp, selon sa fiche). */
  const remind = async (i: Invoice) => {
    setSending(i.id); setMsg('')
    setMsg(`${i.number} : ${await sendReminder(i.id, t)}`)
    setSending(''); reload()
  }
  const tone = (s: Invoice['status']) => (s === 'paid' ? 'ok' : s === 'overdue' ? 'bad' : s === 'sent' ? 'warn' : 'planned')

  const [show, setShow] = useState('')
  const edit = (i: Invoice) => setForm({ ...i, clients: undefined, client_orders: undefined, amount_ttc: undefined, pay_token: undefined })
  const list = usePaged(rows, (i) => [i.number, i.clients?.name, i.client_orders?.reference, t(`inv.${i.status}`), kindKey(i) && t(kindKey(i)), i.amount_ttc], '',
    { of: (i) => i.status, keys: ['draft', 'sent', 'overdue', 'paid', 'cancelled'], label: (k) => t(`inv.${k}`) })
  return (
    <>
      <PageHead title={t('nav.billing')} sub={settings ? `${t('inv.vat')} ${settings.vat_transport} % · ${t('inv.next')} : ${nextInvoiceNumber(settings)}` : undefined}>
        {owner ? <button className="btn em" onClick={newInvoice}><Icon name="plus" size={18} /> {t('inv.new')}</button> : <span className="chip c-planned">{t('inv.readOnly')}</span>}
      </PageHead>
      {msg && <p className="note">{msg}</p>}
      {list.tools}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.invoice')}</th><th>{t('f.client')}</th><th className="num">{t('f.ht')}</th><th className="num">{t('f.ttc')}</th><th>{t('f.due')}</th><th>{t('f.status')}</th><th /><th /></tr></thead>
          <tbody>
            {list.view.map((i) => (
              <tr key={i.id}>
                <td data-l={t('f.invoice')}><button className="lnk" onClick={() => setShow(i.id)}><b dir="ltr">{i.number}</b></button>{kindKey(i) && <div className="note">{t(kindKey(i))}</div>}{i.client_orders?.reference && <><br /><Link className="lnk note" to={`/orders/${i.order_id}`}>{i.client_orders.reference}</Link></>}</td><td data-l={t('f.client')}>{i.clients?.name ?? '—'}</td>
                <td data-l={t('f.ht')} className="num">{money(i.amount_ht)}</td><td data-l={t('f.ttc')} className="num">{money(i.amount_ttc)}</td>
                <td data-l={t('f.due')}>{day(i.due_at)}</td><td data-l={t('f.status')}><Chip tone={tone(i.status)}>{t(`inv.${i.status}`)}</Chip>{i.payment_method && <div className="note">{t(`pm.${i.payment_method}`)}</div>}</td>
                <td>{owner && isInvoice(i) && i.status !== 'paid' && i.status !== 'cancelled' && (
                  <span className="acts">
                    <button className="btn ghost sm" onClick={() => setPaid(i)}>{t('inv.markPaid')}</button>
                    {isOutstanding(i) && <button className="btn ghost sm" disabled={sending === i.id} onClick={() => remind(i)}>{t('inv.remind')}</button>}
                    {isOutstanding(i) && i.pay_token && settings?.platform_card && settings?.addon_payments && <button className="btn ghost sm" onClick={async () => { try { await navigator.clipboard.writeText(`${location.origin}/pay/${i.pay_token}`) } catch { /* ignore */ } setMsg(t('pay.linkCopied')); setTimeout(() => setMsg(''), 2500) }}>{t('pay.link')}</button>}
                  </span>
                )}</td>
                <td>{owner && <span className="acts"><button className="ib" title={t('pdf.download')} aria-label={t('pdf.download')} disabled={pdfBusy === i.id} onClick={() => pdf(i.id)}><Icon name="docs" size={18} /></button><RowActions table="invoices" id={i.id} label={i.number} pending={pending} onEdit={() => setForm({ ...i, clients: undefined, client_orders: undefined, amount_ttc: undefined, pay_token: undefined })} onChanged={() => { reload(); reloadPending() }} /></span>}</td>
              </tr>
            ))}
            {!list.view.length && <tr><td colSpan={8}>{list.none}</td></tr>}
          </tbody>
        </table>
      </div>
      {list.pager}
      {show && settings && <InvoiceDialog id={show} settings={settings} onClose={() => setShow('')} onEdit={owner ? () => { const i = rows.find((x) => x.id === show); setShow(''); if (i) edit(i) } : undefined} />}
      {paid && <EntityForm table="invoices" fields={[{ key: 'payment_method', type: 'select', label: 'pm.title', required: true, options: ['', 'cash', 'transfer', 'cheque', 'bill'], optionLabel: (s) => (s ? t(`pm.${s}`) : '—') }]} initial={{ id: paid.id, payment_method: paid.payment_method ?? '' }} extra={{ status: 'paid' }} title={`${t('inv.markPaid')} · ${paid.number}`} onClose={() => setPaid(null)} onSaved={reload} />}
      {form && <EntityForm table="invoices" fields={INVOICE_FIELDS} initial={form} title={form.id ? t('crud.edit') : t('inv.new')} onClose={() => setForm(null)} onSaved={() => { reload(); reloadSettings() }} />}
    </>
  )
}
