import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { friendlyError } from '../../lib/errors'
import PageHead from '../../components/PageHead'

interface Plan { id: string; name: string; price_mad: number; price_eur: number; price_usd: number; vehicle_limit: number | null; user_limit: number | null; features: string[]; active: boolean }

export default function Plans() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Plan[]>([])
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState('')
  const [subs, setSubs] = useState<Record<string, number>>({})
  /** Sociétés par offre : elles la gardent même si elle n'est plus proposée. */
  useEffect(() => { supabase.rpc('admin_tenants').then(({ data }) => setSubs(((data ?? []) as { plan_id: string }[]).reduce<Record<string, number>>((n, c) => ({ ...n, [c.plan_id]: (n[c.plan_id] ?? 0) + 1 }), {}))) }, [])
  useEffect(() => { supabase.from('plans').select('*').order('sort').then(({ data }) => setRows((data ?? []) as Plan[])) }, [])
  const set = (id: string, k: keyof Plan, v: string) => setRows((r) => r.map((p) => (p.id === id ? { ...p, [k]: k === 'features' ? v.split(',').map((s) => s.trim()).filter(Boolean) : k === 'name' ? v : v === '' ? null : Number(v) } : p)))
  // L'interrupteur s'enregistre seul : le formulaire ne le renvoie pas, pour ne pas annuler un changement fait ailleurs
  const save = async ({ active: _active, ...p }: Plan) => { setErr(''); setMsg(''); const { error } = await supabase.from('plans').update(p).eq('id', p.id); if (error) setErr(friendlyError(error).message); else setMsg(t('settings.saved')) }
  const toggle = async (p: Plan) => {
    const active = !p.active
    setBusy(p.id); setErr(''); setMsg('')
    const { error } = await supabase.from('plans').update({ active }).eq('id', p.id)
    setBusy('')
    if (error) { setErr(friendlyError(error).message); return }
    setRows((r) => r.map((x) => (x.id === p.id ? { ...x, active } : x)))
    setMsg(t(active ? 'plans.nowOn' : 'plans.nowOff', { plan: p.name }))
  }
  return (
    <>
      <PageHead title={t('admin.plans')} sub={t('plans.help')} />
      {msg && <p className="note" role="status">{msg}</p>}
      {err && <p className="errbox" role="alert">{err}</p>}
      <div className="sgrid">
        {rows.map((p) => (
          <form key={p.id} className={`card${p.active ? '' : ' off'}`} onSubmit={(e) => { e.preventDefault(); save(p) }}>
            <div className="swr">
              <span><b>{t(p.active ? 'plans.on' : 'plans.off')}</b><small>{t('plans.companies', { n: subs[p.id] ?? 0 })}{!p.active && !!subs[p.id] && ` · ${t('plans.keep')}`}</small></span>
              <button type="button" role="switch" className="sw" aria-checked={p.active} aria-label={`${t('plans.on')} · ${p.name}`} disabled={busy === p.id} onClick={() => toggle(p)} />
            </div>
            <div className="fg">
              <label className="w">{t('admin.plan')}<input value={p.name} onChange={(e) => set(p.id, 'name', e.target.value)} /></label>
              {(['price_mad', 'price_eur', 'price_usd'] as const).map((k) => <label key={k}>{k.slice(6).toUpperCase()} / {t('subs.month')}<input type="number" min="0" value={p[k]} onChange={(e) => set(p.id, k, e.target.value)} /></label>)}
              <label>{t('admin.vehicles')}<input type="number" min="1" value={p.vehicle_limit ?? ''} placeholder="∞" onChange={(e) => set(p.id, 'vehicle_limit', e.target.value)} /></label>
              <label>{t('plans.drivers')}<input value={p.vehicle_limit ?? '∞'} readOnly disabled /></label>
              <label>{t('plans.office')}<input type="number" min="1" value={p.user_limit ?? ''} placeholder="∞" onChange={(e) => set(p.id, 'user_limit', e.target.value)} /></label>
              <label className="w">{t('plans.features')}<input value={p.features.join(', ')} onChange={(e) => set(p.id, 'features', e.target.value)} /></label>
            </div>
            <div className="row"><button className="btn em">{t('common.save')}</button></div>
          </form>
        ))}
      </div>
    </>
  )
}
