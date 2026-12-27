import { dateTime } from '../../lib/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { usePaged } from '../../lib/paged'
import { fetchAll } from '../../lib/data'
import PageHead from '../../components/PageHead'

interface Row { id: number; actor_kind: string; action: string; target: string | null; details: unknown; created_at: string }

export default function Audit() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Row[]>([])
  useEffect(() => { fetchAll<Row>((a, b) => supabase.from('audit_log').select('*').order('created_at', { ascending: false }).order('id').range(a, b)).then(setRows, () => {}) }, [])
  const list = usePaged(rows, (r) => [dateTime(r.created_at), t(`audit.${r.actor_kind}`), r.action, r.target, r.details ? JSON.stringify(r.details) : ''])
  return (
    <>
      <PageHead title={t('admin.audit')} />
      {list.tools}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.date')}</th><th>{t('audit.actor')}</th><th>{t('audit.action')}</th><th>{t('audit.target')}</th><th /></tr></thead>
          <tbody>
            {list.view.map((r) => (
              <tr key={r.id}><td data-l={t('f.date')}>{dateTime(r.created_at)}</td><td data-l={t('audit.actor')}>{t(`audit.${r.actor_kind}`)}</td><td data-l={t('audit.action')}><b>{r.action}</b></td><td data-l={t('audit.target')} dir="ltr">{r.target ?? '—'}</td><td><code>{r.details ? JSON.stringify(r.details).slice(0, 120) : ''}</code></td></tr>
            ))}
            {!list.view.length && <tr><td colSpan={5}>{list.none}</td></tr>}
          </tbody>
        </table>
      </div>
      {list.pager}
    </>
  )
}
