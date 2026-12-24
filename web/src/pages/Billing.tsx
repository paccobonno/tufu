import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/data'
import { day, money } from '../lib/i18n'
import { useSettings } from '../lib/settings'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { INVOICE_FIELDS } from '../lib/entities'
import { useProfile } from '../lib/session'
import type { Invoice } from '../lib/types'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import PageHead from '../components/PageHead'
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

  const newInvoice = async () => {
    // Le propriétaire réserve le numéro suivant ; l'opérateur reçoit une proposition qu'il peut corriger
    let number = settings ? `${settings.invoice_prefix}${String(settings.invoice_next).padStart(4, '0')}` : ''
    if (me.role === 'owner') {
      const { data } = await supabase.rpc('next_invoice_number')
      if (data) number = data as string
      reloadSettings()
    }
    const due = new Date(); due.setDate(due.getDate() + (settings?.payment_terms_days ?? 30))
    setForm({ number, status: 'draft', vat_rate: settings?.vat_transport ?? 14, due_at: due.toISOString().slice(0, 10), company_id: me.company_id })
  }
  const set = async (id: string, patch: Partial<Invoice> & { last_reminder_at?: string }, note?: string) => {
    await supabase.from('invoices').update(patch).eq('id', id)
    if (note) { setMsg(note); setTimeout(() => setMsg(''), 2500) }
    reload()
  }
  const tone = (s: Invoice['status']) => (s === 'paid' ? 'ok' : s === 'overdue' ? 'bad' : s === 'sent' ? 'warn' : 'planned')

  return (
    <>
      <PageHead title={t('nav.billing')} sub={settings ? `${t('inv.vat')} ${settings.vat_transport} % · ${t('inv.next')} : ${settings.invoice_prefix}${String(settings.invoice_next).padStart(4, '0')}` : undefined}>
        {owner ? <button className="btn em" onClick={newInvoice}><Icon name="plus" size={18} /> {t('inv.new')}</button> : <span className="chip c-planned">{t('inv.readOnly')}</span>}
      </PageHead>
      {msg && <p className="note">{msg}</p>}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.invoice')}</th><th>{t('f.client')}</th><th className="num">{t('f.ht')}</th><th className="num">{t('f.ttc')}</th><th>{t('f.due')}</th><th>{t('f.status')}</th><th /><th /></tr></thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id}>
                <td data-l={t('f.invoice')}><b dir="ltr">{i.number}</b>{i.client_orders?.reference && <><br /><a className="lnk note" href={`/orders/${i.order_id}`}>{i.client_orders.reference}</a></>}</td><td data-l={t('f.client')}>{i.clients?.name ?? '—'}</td>
                <td data-l={t('f.ht')} className="num">{money(i.amount_ht)}</td><td data-l={t('f.ttc')} className="num">{money(i.amount_ttc)}</td>
                <td data-l={t('f.due')}>{day(i.due_at)}</td><td data-l={t('f.status')}><Chip tone={tone(i.status)}>{t(`inv.${i.status}`)}</Chip>{i.payment_method && <div className="note">{t(`pm.${i.payment_method}`)}</div>}</td>
                <td>{owner && i.status !== 'paid' && i.status !== 'cancelled' && (
                  <span className="acts">
                    <button className="btn ghost sm" onClick={() => setPaid(i)}>{t('inv.markPaid')}</button>
                    <button className="btn ghost sm" onClick={() => set(i.id, { last_reminder_at: new Date().toISOString() }, t('inv.reminded'))}>{t('inv.remind')}</button>
                    {i.pay_token && settings?.platform_card && settings?.addon_payments && <button className="btn ghost sm" onClick={async () => { try { await navigator.clipboard.writeText(`${location.origin}/pay/${i.pay_token}`) } catch { /* ignore */ } setMsg(t('pay.linkCopied')); setTimeout(() => setMsg(''), 2500) }}>{t('pay.link')}</button>}
                  </span>
                )}</td>
                <td>{owner && <span className="acts"><button className="ib" title={t('pdf.download')} aria-label={t('pdf.download')} disabled={pdfBusy === i.id} onClick={() => pdf(i.id)}><Icon name="docs" size={18} /></button><RowActions table="invoices" id={i.id} label={i.number} pending={pending} onEdit={() => setForm({ ...i, clients: undefined, client_orders: undefined, amount_ttc: undefined, pay_token: undefined })} onChanged={() => { reload(); reloadPending() }} /></span>}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
      {paid && <EntityForm table="invoices" fields={[{ key: 'payment_method', type: 'select', label: 'pm.title', required: true, options: ['', 'cash', 'transfer', 'cheque', 'bill'], optionLabel: (s) => (s ? t(`pm.${s}`) : '—') }]} initial={{ id: paid.id, payment_method: paid.payment_method ?? '' }} extra={{ status: 'paid' }} title={`${t('inv.markPaid')} · ${paid.number}`} onClose={() => setPaid(null)} onSaved={reload} />}
      {form && <EntityForm table="invoices" fields={INVOICE_FIELDS} initial={form} title={form.id ? t('crud.edit') : t('inv.new')} onClose={() => setForm(null)} onSaved={reload} />}
    </>
  )
}
