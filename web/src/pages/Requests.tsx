import { dateTime } from '../lib/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useProfile } from '../lib/session'
import Chip from '../components/Chip'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'
import { friendlyError } from '../lib/errors'

interface Req { id: string; table_name: string; record_id: string; label: string; reason: string | null; requested_by: string; status: 'pending' | 'approved' | 'rejected'; created_at: string }
const SECTION: Record<string, string> = { vehicles: 'nav.fleet', fuel_vouchers: 'nav.fuel', fuel_stations: 'nav.fuel', invoices: 'nav.billing', subcontractors: 'nav.subcontracting', transport_orders: 'nav.subcontracting', missions: 'nav.missions', clients: 'nav.clients', client_orders: 'nav.orders', mission_documents: 'docs.title', drivers: 'nav.drivers', freight_posts: 'nav.market' }

export default function Requests() {
  const { t } = useTranslation()
  const me = useProfile()
  const owner = me.role === 'owner'
  const [rows, setRows] = useState<Req[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [errMsg, setErrMsg] = useState('')
  const load = async () => {
    const { data } = await supabase.from('deletion_requests').select('*').order('created_at', { ascending: false })
    setRows((data ?? []) as Req[])
    const { data: p } = await supabase.from('profiles').select('id, full_name')
    setNames(Object.fromEntries((p ?? []).map((x: { id: string; full_name: string }) => [x.id, x.full_name])))
  }
  useEffect(() => { load() }, [])
  const decide = async (id: string, approve: boolean) => {
    const { error } = await supabase.rpc('decide_deletion', { req: id, approve })
    setErrMsg('')
    if (error) setErrMsg(friendlyError(error).message)
    load()
  }
  const sorted = [...rows].sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1))
  const list = usePaged(sorted, (r) => [r.label, r.reason, names[r.requested_by], t(SECTION[r.table_name] ?? r.table_name), t(`req.${r.status}`)], '',
    { of: (r) => r.status, keys: ['pending', 'approved', 'rejected'], label: (k) => t(`req.${k}`) })
  return (
    <>
      <PageHead title={t('req.title')} sub={owner ? t('req.subOwner') : t('req.subOp')} />
      {errMsg && <p className="errbox" role="alert">{errMsg}</p>}
      {list.tools}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('req.item')}</th><th>{t('req.section')}</th><th>{t('req.by')}</th><th>{t('f.date')}</th><th>{t('req.reason')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {list.view.map((r) => (
              <tr key={r.id}>
                <td data-l={t('req.item')}><b>{r.label}</b></td><td data-l={t('req.section')}>{t(SECTION[r.table_name] ?? r.table_name)}</td>
                <td data-l={t('req.by')}>{r.requested_by ? names[r.requested_by] ?? '—' : t('team.gone')}</td><td data-l={t('f.date')}>{dateTime(r.created_at)}</td>
                <td data-l={t('req.reason')}>{r.reason ?? '—'}</td>
                <td data-l={t('f.status')}><Chip tone={r.status === 'pending' ? 'warn' : r.status === 'approved' ? 'delivered' : 'planned'}>{t(`req.${r.status}`)}</Chip></td>
                <td>{owner && r.status === 'pending' && (
                  <span className="acts"><button className="btn sm" onClick={() => decide(r.id, true)}>{t('req.approve')}</button><button className="btn ghost sm" onClick={() => decide(r.id, false)}>{t('req.reject')}</button></span>
                )}</td>
              </tr>
            ))}
            {!list.view.length && <tr><td colSpan={7}>{list.none}</td></tr>}
          </tbody>
        </table>
      </div>
      {list.pager}
    </>
  )
}
