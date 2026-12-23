import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { money } from '../../lib/i18n'
import Chip from '../../components/Chip'
import Icon from '../../components/Icon'
import PageHead from '../../components/PageHead'

interface D {
  company: { id: string; name: string; country: string; currency: string; plan_id: string; status: string; trial_ends_at: string | null; created_at: string; gateway: string }
  settings: { legal_name: string | null; city: string | null; phone: string | null; email: string | null; ice: string | null } | null
  users: { name: string; role: string; active: boolean; email: string | null; last_sign_in_at: string | null }[]
  vehicles: number; missions_30d: number; invoiced_30d: number; weekly_missions: number[]; deals: number; open_tickets: number
  payments: { created_at: string; amount: number; currency: string; provider: string; status: string }[]
  notes: { body: string; created_at: string }[]
  active_days_30d: number; last_seen: string | null; nps: number | null; vehicle_usage: number | null; health: number
}

export default function TenantDetail() {
  const { id } = useParams()
  const { t } = useTranslation()
  const [d, setD] = useState<D | null>(null)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const load = () => supabase.rpc('admin_tenant_detail', { tenant: id }).then(({ data, error }) => (error ? setErr(error.message) : setD(data as D)))
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <p className="err">{err}</p>
  if (!d) return <p className="note">{t('common.loading')}</p>
  const addNote = async (e: FormEvent) => { e.preventDefault(); if (!note.trim()) return; await supabase.from('tenant_notes').insert({ company_id: id, body: note.trim() }); setNote(''); load() }
  const max = Math.max(1, ...d.weekly_missions)
  const ago = (s: string | null) => (s ? `${Math.round((Date.now() - Date.parse(s)) / 864e5)} j` : '—')
  const signals = [
    (d.vehicle_usage ?? 0) >= 0.8 && t('td.upsell'),
    (d.company.status === 'past_due' || d.active_days_30d < 5) && t('td.churn'),
    (d.nps ?? 0) >= 9 && t('td.promoter'),
  ].filter(Boolean) as string[]
  return (
    <>
      <Link to="/admin/tenants" className="back"><Icon name="back" size={18} /> {t('admin.tenants')}</Link>
      <PageHead title={d.settings?.legal_name || d.company.name} sub={`${d.settings?.city ?? ''} · ${d.company.country} · ${d.company.currency} · ${d.company.gateway.toUpperCase()}${d.settings?.ice ? ` · ICE ${d.settings.ice}` : ''}`} />
      <div className="kpis">
        <div className={`kpi${d.health >= 70 ? ' hi' : d.health < 45 ? ' al' : ''}`}><b>{d.health}/100</b><span>{t('td.health')}</span></div>
        <div className="kpi"><b>{d.company.plan_id}</b><span><Chip tone={d.company.status === 'active' ? 'ok' : 'warn'}>{t(`ts.${d.company.status}`)}</Chip></span></div>
        <div className="kpi"><b>{d.vehicles}</b><span>{t('admin.vehicles')}</span></div>
        <div className="kpi"><b>{d.missions_30d}</b><span>{t('td.missions')}</span></div>
        <div className="kpi"><b>{money(d.invoiced_30d)}</b><span>{t('td.invoiced')}</span></div>
        <div className="kpi"><b>{d.active_days_30d}/30</b><span>{t('td.activeDays')}</span></div>
        <div className="kpi"><b>{ago(d.last_seen)}</b><span>{t('td.lastSeen')}</span></div>
        <div className="kpi"><b>{d.nps ?? '—'}</b><span>NPS</span></div>
      </div>
      <div className="g2">
        <div className="card"><h2>{t('td.usage')}</h2>
          <div className="vbars">{d.weekly_missions.map((w, i) => <div key={i}><i style={{ height: `${(w / max) * 100}%` }} /><small>{w}</small></div>)}</div>
        </div>
        <div className="card"><h2>{t('td.signals')}</h2>{signals.length ? <ul className="tl">{signals.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="note">{t('common.empty')}</p>}
          <p className="note">{t('admin.tickets')} : {d.open_tickets} · {t('nav.market')} : {d.deals}</p></div>
      </div>
      <div className="g2" style={{ marginTop: 16 }}>
        <div className="card scroll"><h2>{t('admin.users')}</h2><table className="stack"><tbody>
          {d.users.map((u, i) => <tr key={i}><td><b>{u.name}</b><br /><small className="note" dir="ltr">{u.email}</small></td><td>{t(`role.${u.role}`)}</td><td>{ago(u.last_sign_in_at)}</td><td>{!u.active && <Chip tone="bad">{t('team.inactive')}</Chip>}</td></tr>)}
        </tbody></table></div>
        <div className="card scroll"><h2>{t('admin.payments')}</h2><table className="stack"><tbody>
          {d.payments.map((p, i) => <tr key={i}><td>{new Date(p.created_at).toLocaleDateString()}</td><td className="num">{money(p.amount)} {p.currency}</td><td>{p.provider.toUpperCase()}</td><td><Chip tone={p.status === 'paid' ? 'ok' : 'bad'}>{t(`pay.${p.status}`)}</Chip></td></tr>)}
          {!d.payments.length && <tr><td>{t('common.empty')}</td></tr>}
        </tbody></table></div>
      </div>
      <form className="card" style={{ marginTop: 16 }} onSubmit={addNote}>
        <h2>{t('td.notes')}</h2>
        {d.notes.map((n, i) => <p key={i} className="note"><b>{new Date(n.created_at).toLocaleDateString()}</b> · {n.body}</p>)}
        <div className="chatf"><input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={t('td.addNote')} /><button className="btn em">{t('common.save')}</button></div>
      </form>
    </>
  )
}
