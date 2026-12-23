import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/data'
import { day, money } from '../lib/i18n'
import type { Invoice } from '../lib/types'
import Chip from '../components/Chip'
import PageHead from '../components/PageHead'
import { useSettings } from '../lib/settings'

export default function Billing() {
  const { t } = useTranslation()
  const { rows, reload } = useTable<Invoice>('invoices', '*, clients(name)', 'issued_at')
  const { settings } = useSettings()
  const remind = async (id: string) => {
    // Journalise la relance ; l'envoi réel (email/WhatsApp) se branche ici via une Edge Function.
    await supabase.from('invoices').update({ last_reminder_at: new Date().toISOString() }).eq('id', id)
    reload()
  }
  const tone = (s: Invoice['status']) => (s === 'paid' ? 'ok' : s === 'overdue' ? 'bad' : s === 'sent' ? 'warn' : 'planned')
  return (
    <>
      <PageHead title={t('nav.billing')} sub={settings ? `${t('inv.vat')} ${settings.vat_transport} % · ${t('inv.next')} : ${settings.invoice_prefix}${String(settings.invoice_next).padStart(4, '0')}` : undefined} />
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.invoice')}</th><th>{t('f.client')}</th><th className="num">{t('f.ht')}</th><th className="num">{t('f.ttc')}</th><th>{t('f.due')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id}>
                <td data-l={t('f.invoice')}><b>{i.number}</b></td><td data-l={t('f.client')}>{i.clients?.name ?? '—'}</td>
                <td data-l={t('f.ht')} className="num">{money(i.amount_ht)}</td><td data-l={t('f.ttc')} className="num">{money(i.amount_ttc)}</td>
                <td data-l={t('f.due')}>{day(i.due_at)}</td><td data-l={t('f.status')}><Chip tone={tone(i.status)}>{t(`inv.${i.status}`)}</Chip></td>
                <td>{(i.status === 'sent' || i.status === 'overdue') && <button className="btn ghost" onClick={() => remind(i.id)}>{t('inv.remind')}</button>}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
