import { dateTime } from '../../lib/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import PageHead from '../../components/PageHead'

interface Row { id: number; actor_kind: string; action: string; target: string | null; details: unknown; created_at: string }

export default function Audit() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Row[]>([])
  useEffect(() => { supabase.from('audit_log').select('*').order('created_at', { ascending: false }).limit(300).then(({ data }) => setRows((data ?? []) as Row[])) }, [])
  return (
    <>
      <PageHead title={t('admin.audit')} />
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.date')}</th><th>{t('audit.actor')}</th><th>{t('audit.action')}</th><th>{t('audit.target')}</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}><td data-l={t('f.date')}>{dateTime(r.created_at)}</td><td data-l={t('audit.actor')}>{t(`audit.${r.actor_kind}`)}</td><td data-l={t('audit.action')}><b>{r.action}</b></td><td data-l={t('audit.target')} dir="ltr">{r.target ?? '—'}</td><td><code>{r.details ? JSON.stringify(r.details).slice(0, 120) : ''}</code></td></tr>
            ))}
            {!rows.length && <tr><td colSpan={5}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
