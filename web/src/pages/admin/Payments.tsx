import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { money, dateTime } from '../../lib/i18n'
import Chip from '../../components/Chip'
import PageHead from '../../components/PageHead'
import PlanRequests from '../../components/PlanRequests'

interface Pay { id: string; company_id: string; purpose: string; provider: string; amount: number; currency: string; status: string; provider_ref: string | null; created_at: string }

export default function Payments() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Pay[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  useEffect(() => {
    (async () => {
      setRows(((await supabase.from('payments').select('*').order('created_at', { ascending: false }).limit(200)).data ?? []) as Pay[])
      const { data } = await supabase.rpc('admin_tenants')
      setNames(Object.fromEntries(((data ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name])))
    })()
  }, [])
  return (
    <>
      <PageHead title={t('admin.payments')} sub="CMI (MAD) · Stripe (EUR, USD…)" />
      <PlanRequests names={names} />
      <div className="card scroll">
        <h2>{t('plan.payments')}</h2>
        <table className="stack">
          <thead><tr><th>{t('f.date')}</th><th>{t('market.company')}</th><th>{t('f.type')}</th><th className="num">{t('f.amount')}</th><th>{t('admin.gateway')}</th><th>{t('f.ref2')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td data-l={t('f.date')}>{dateTime(p.created_at)}</td><td data-l={t('market.company')}><b>{names[p.company_id] ?? '—'}</b></td>
                <td data-l={t('f.type')}>{t(`pay.${p.purpose}`)}</td><td data-l={t('f.amount')} className="num">{money(p.amount)} {p.currency}</td>
                <td data-l={t('admin.gateway')}>{p.provider.toUpperCase()}</td><td data-l={t('f.ref2')} dir="ltr">{p.provider_ref ?? '—'}</td>
                <td data-l={t('f.status')}><Chip tone={p.status === 'paid' ? 'ok' : p.status === 'failed' ? 'bad' : 'warn'}>{t(`pay.${p.status}`)}</Chip></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
