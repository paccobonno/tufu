import { fetchAll } from '../../lib/data'
import { day } from '../../lib/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { usePaged } from '../../lib/paged'
import PageHead from '../../components/PageHead'

interface F { id: string; company_id: string; score: number; comment: string | null; created_at: string }

export default function Satisfaction() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<F[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  useEffect(() => {
    (async () => {
      setRows(await fetchAll<F>((a, b) => supabase.from('feedback').select('*').order('created_at', { ascending: false }).order('id').range(a, b)).catch(() => [] as F[]))
      const { data } = await supabase.rpc('admin_tenants')
      setNames(Object.fromEntries(((data ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name])))
    })()
  }, [])
  const pro = rows.filter((r) => r.score >= 9).length, det = rows.filter((r) => r.score <= 6).length
  const nps = rows.length ? Math.round(((pro - det) / rows.length) * 100) : 0
  const list = usePaged(rows, null)
  return (
    <>
      <PageHead title={t('admin.satisfaction')} sub={t('sat.flow')} />
      <div className="kpis">
        <div className="kpi hi"><b>{nps > 0 ? '+' : ''}{nps}</b><span>{t('sat.nps')}</span></div>
        <div className="kpi"><b>{pro}</b><span>{t('sat.promoters')}</span></div>
        <div className={`kpi${det ? ' al' : ''}`}><b>{det}</b><span>{t('sat.detractors')}</span></div>
        <div className="kpi"><b>{rows.length}</b><span>{t('sat.responses')}</span></div>
      </div>
      <div className="card scroll"><table className="stack"><tbody>
        {list.view.map((r) => <tr key={r.id}><td><span className={`hs ${r.score >= 9 ? 'g' : r.score >= 7 ? 'a' : 'r'}`}>{r.score}</span></td><td><b>{names[r.company_id] ?? '—'}</b>{r.comment && <><br /><small className="note">{r.comment}</small></>}</td><td>{day(r.created_at)}</td></tr>)}
        {!list.view.length && <tr><td>{list.none}</td></tr>}
      </tbody></table>{list.pager}</div>
    </>
  )
}
