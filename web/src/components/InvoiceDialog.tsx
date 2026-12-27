import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { day, locale } from '../lib/i18n'
import { invoiceLines, loadInvoice } from '../lib/invoiceLines'
import { downloadInvoicePdf } from '../lib/invoicePdf'
import { friendlyError } from '../lib/errors'
import type { Settings } from '../lib/settings'
import Chip from './Chip'
import Icon from './Icon'

/** Facture à l'écran : mêmes lignes et mêmes totaux que le PDF. */
export default function InvoiceDialog({ id, settings, onClose, onEdit }: { id: string; settings: Settings; onClose: () => void; onEdit?: () => void }) {
  const { t } = useTranslation()
  const [d, setD] = useState<Awaited<ReturnType<typeof loadInvoice>> | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { loadInvoice(id, Number(settings.vat_transport ?? 14)).then(setD, (e) => setErr(friendlyError(e).message)) }, [id, settings.vat_transport])
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [onClose])
  const n = (x: number) => new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(x)
  const pdf = async () => { setBusy(true); try { await downloadInvoicePdf(id, settings) } catch (e) { setErr(friendlyError(e as { message?: string }).message) } setBusy(false) }
  const inv = d?.inv, c = inv?.clients
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg wide" role="dialog" aria-modal="true" aria-label={inv ? `${t('pdf.invoice')} ${inv.number}` : t('pdf.invoice')}>
        {err && <p className="errbox" role="alert">{err}</p>}
        {!d || !inv ? !err && <p className="note">{t('common.loading')}</p> : <>
          <div className="ivh">
            <div><h2>{t(inv.kind === 'quote' ? 'pdf.quote' : inv.kind === 'credit_note' ? 'pdf.credit' : 'pdf.invoice')} <bdi dir="ltr">{inv.number}</bdi></h2>
              <p className="note">{t('pdf.issued')} : {day(inv.issued_at)}{inv.due_at && <><br />{t('pdf.due')} : {day(inv.due_at)}</>}{inv.client_orders && <><br />{t('co.refShort')} : <bdi dir="ltr">{inv.client_orders.reference}</bdi></>}</p>
              <Chip tone={inv.status === 'paid' ? 'ok' : inv.status === 'overdue' ? 'bad' : inv.status === 'sent' ? 'warn' : 'planned'}>{t(`inv.${inv.status}`)}</Chip></div>
            <div className="ivc"><span>{t('pdf.billTo')}</span><b>{c?.name ?? '—'}</b>{[c?.address, c?.city].filter(Boolean).join(', ') && <small>{[c?.address, c?.city].filter(Boolean).join(', ')}</small>}{c?.ice && <small><bdi dir="ltr">ICE {c.ice}</bdi></small>}</div>
          </div>
          <table className="stack ivl">
            <thead><tr><th>{t('inv.code')}</th><th>{t('pdf.description')}</th><th className="num">{t('inv.qty')}</th><th className="num">{t('inv.unit')}</th><th className="num">{t('pdf.vat')}</th><th className="num">{t('inv.lineTotal')}</th></tr></thead>
            <tbody>
              {invoiceLines(inv, d.rate, d.linked, d.ofOrder, t, (s) => day(s)).map((l, i) => (
                <tr key={i}>
                  <td data-l={t('inv.code')}><b dir="ltr">{l.code || '—'}</b></td><td data-l={t('pdf.description')}><b>{l.label}</b>{l.details.map((x) => <small key={x}>{x}</small>)}</td>
                  <td data-l={t('inv.qty')} className="num">{l.qty}</td><td data-l={t('inv.unit')} className="num">{n(l.unit)}</td><td data-l={t('pdf.vat')} className="num">{l.vat} %</td><td data-l={t('inv.lineTotal')} className="num"><b>{n(l.total)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="ivt"><div><dt>{t('inv.totalHt')}</dt><dd>{n(d.ht)}</dd></div><div><dt>{t('pdf.vat')} {d.rate} %</dt><dd>{n(d.vat)}</dd></div><div className="big"><dt>{t('inv.totalTtc')}</dt><dd>{n(d.ttc)} DH</dd></div></dl>
        </>}
        <div className="row">
          <button type="button" className="btn ghost" onClick={onClose}>{t('common.close')}</button>
          {onEdit && inv && <button type="button" className="btn ghost" onClick={onEdit}><Icon name="edit" size={18} />{t('crud.edit')}</button>}
          {inv && <button type="button" className="btn em" disabled={busy} onClick={pdf} aria-label={t('pdf.download')}><Icon name="download" size={18} />PDF</button>}
        </div>
      </div>
    </div>
  )
}
