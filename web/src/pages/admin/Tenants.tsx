import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { day } from '../../lib/i18n'
import { usePaged } from '../../lib/paged'
import Chip from '../../components/Chip'
import PageHead from '../../components/PageHead'
import { friendlyError } from '../../lib/errors'

interface T { id: string; name: string; country: string; currency: string; gateway: string; plan_id: string; status: string; trial_ends_at: string | null; vehicles: number; users: number }
const tone = (s: string) => (s === 'active' ? 'ok' : s === 'trial' ? 'en_route' : s === 'past_due' ? 'warn' : 'bad')

export default function Tenants() {
  const { t } = useTranslation()
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const [rows, setRows] = useState<T[]>([])
  const load = async () => setRows(((await supabase.rpc('admin_tenants')).data ?? []) as T[])
  const [plans, setPlans] = useState<{ id: string; name: string; active?: boolean }[]>([])
  useEffect(() => { load(); supabase.from('plans').select('id, name, active').order('sort').then(({ data }) => setPlans(data ?? [])) }, [])
  const update = async (id: string, patch: Record<string, unknown>, ask?: string) => {
    if (ask && !confirm(ask)) return
    const { error } = await supabase.rpc('admin_update_tenant', { tenant: id, patch })
    setErr(error ? friendlyError(error).message : '')
    load()
  }
  const list = usePaged(rows, (r) => [r.name, r.country, r.plan_id, r.gateway, t(`ts.${r.status}`)], '',
    { of: (r) => r.status, keys: ['trial', 'active', 'past_due', 'suspended'], label: (k) => t(`ts.${k}`) })
  return (
    <>
      <PageHead title={t('admin.tenants')}>
        <button className="btn em" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/?signup=1`).then(() => setCopied(true), () => {}) }}>{copied ? t('admin.signupCopied') : t('admin.signupLink')}</button>
      </PageHead>
      {err && <p className="errbox" role="alert">{err}</p>}
      {list.tools}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('market.company')}</th><th>{t('admin.country')}</th><th>{t('admin.plan')}</th><th>{t('admin.gateway')}</th><th>{t('f.status')}</th><th className="num">{t('admin.vehicles')}</th><th className="num">{t('admin.users')}</th><th /></tr></thead>
          <tbody>
            {list.view.map((r) => (
              <tr key={r.id}>
                <td data-l={t('market.company')}><Link className="lnk" to={`/admin/tenants/${r.id}`}><b>{r.name}</b></Link></td><td data-l={t('admin.country')}>{r.country} · {r.currency}</td>
                <td data-l={t('admin.plan')}><select value={r.plan_id} onChange={(e) => update(r.id, { plan_id: e.target.value })}>{plans.filter((p) => p.active !== false || p.id === r.plan_id).map((p) => <option key={p.id} value={p.id}>{p.name}{p.active === false ? ` (${t('plans.off')})` : ''}</option>)}</select></td>
                <td data-l={t('admin.gateway')}><select value={r.gateway} onChange={(e) => update(r.id, { gateway: e.target.value })}><option value="cmi">CMI</option><option value="stripe">Stripe</option></select></td>
                <td data-l={t('f.status')}><Chip tone={tone(r.status)}>{t(`ts.${r.status}`)}</Chip>{r.status === 'trial' && <small className="note"> → {day(r.trial_ends_at)}</small>}</td>
                <td data-l={t('admin.vehicles')} className="num">{r.vehicles}</td><td data-l={t('admin.users')} className="num">{r.users}</td>
                <td><span className="acts">
                  {r.status === 'trial' && <button className="btn ghost sm" onClick={() => update(r.id, { extend_trial_days: 14 })}>{t('admin.extend')}</button>}
                  {r.status === 'suspended'
                    ? <button className="btn ghost sm" onClick={() => update(r.id, { status: 'active' })}>{t('admin.reactivate')}</button>
                    : <button className="btn ghost sm" onClick={() => update(r.id, { status: 'suspended' }, `${t('admin.suspend')} · ${r.name} ?`)}>{t('admin.suspend')}</button>}
                </span></td>
              </tr>
            ))}
            {!list.view.length && <tr><td colSpan={8}>{list.none}</td></tr>}
          </tbody>
        </table>
      </div>
      {list.pager}
    </>
  )
}
