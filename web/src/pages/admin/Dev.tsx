import { day } from '../../lib/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import Chip from '../../components/Chip'
import PageHead from '../../components/PageHead'

interface Task { id: string; title: string; details: string | null; github_issue_url: string | null; status: string; created_at: string }

export default function Dev() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Task[]>([])
  useEffect(() => { supabase.from('dev_tasks').select('*').order('created_at', { ascending: false }).then(({ data }) => setRows((data ?? []) as Task[])) }, [])
  return (
    <>
      <PageHead title={t('dev.title')} sub={t('dev.help')} />
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.date')}</th><th>{t('support.subject')}</th><th>{t('dev.issue')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td data-l={t('f.date')}>{day(r.created_at)}</td><td data-l={t('support.subject')}><b>{r.title}</b></td>
                <td data-l={t('dev.issue')}>{r.github_issue_url?.startsWith('https://') ? <a className="lnk" href={r.github_issue_url} target="_blank" rel="noreferrer">GitHub</a> : '—'}</td>
                <td data-l={t('f.status')}><Chip tone={r.status === 'done' ? 'delivered' : r.status === 'failed' ? 'bad' : 'en_route'}>{t(`dev.${r.status}`)}</Chip></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={4}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
