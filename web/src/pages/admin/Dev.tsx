import { day } from '../../lib/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import Chip from '../../components/Chip'
import { usePaged } from '../../lib/paged'
import PageHead from '../../components/PageHead'

interface Task { id: string; title: string; details: string | null; github_issue_url: string | null; status: string; created_at: string }

export default function Dev() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Task[]>([])
  useEffect(() => { supabase.from('dev_tasks').select('*').order('created_at', { ascending: false }).then(({ data }) => setRows((data ?? []) as Task[])) }, [])
  const list = usePaged(rows, (r) => [r.title], '', { of: (r) => r.status, keys: [...new Set(rows.map((r) => r.status))], label: (k) => t(`dev.${k}`) })
  return (
    <>
      <PageHead title={t('dev.title')} sub={t('dev.help')} />
      {list.tools}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.date')}</th><th>{t('support.subject')}</th><th>{t('dev.issue')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {list.view.map((r) => (
              <tr key={r.id}>
                <td data-l={t('f.date')}>{day(r.created_at)}</td><td data-l={t('support.subject')}><b>{r.title}</b></td>
                <td data-l={t('dev.issue')}>{r.github_issue_url?.startsWith('https://') ? <a className="lnk" href={r.github_issue_url} target="_blank" rel="noreferrer">GitHub</a> : '—'}</td>
                <td data-l={t('f.status')}><Chip tone={r.status === 'done' ? 'delivered' : r.status === 'failed' ? 'bad' : 'en_route'}>{t(`dev.${r.status}`)}</Chip></td>
              </tr>
            ))}
            {!list.view.length && <tr><td colSpan={4}>{list.none}</td></tr>}
          </tbody>
        </table>
      </div>
      {list.pager}
    </>
  )
}
