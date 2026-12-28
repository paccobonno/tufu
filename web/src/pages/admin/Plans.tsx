import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import PageHead from '../../components/PageHead'

interface Plan { id: string; name: string; price_mad: number; price_eur: number; price_usd: number; vehicle_limit: number | null; user_limit: number | null; features: string[] }

export default function Plans() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Plan[]>([])
  const [msg, setMsg] = useState('')
  useEffect(() => { supabase.from('plans').select('*').order('sort').then(({ data }) => setRows((data ?? []) as Plan[])) }, [])
  const set = (id: string, k: keyof Plan, v: string) => setRows((r) => r.map((p) => (p.id === id ? { ...p, [k]: k === 'features' ? v.split(',').map((s) => s.trim()).filter(Boolean) : k === 'name' ? v : v === '' ? null : Number(v) } : p)))
  const save = async (p: Plan) => { const { error } = await supabase.from('plans').update(p).eq('id', p.id); setMsg(error ? error.message : t('settings.saved')) }
  return (
    <>
      <PageHead title={t('admin.plans')} />
      {msg && <p className="note">{msg}</p>}
      <div className="sgrid">
        {rows.map((p) => (
          <form key={p.id} className="card" onSubmit={(e) => { e.preventDefault(); save(p) }}>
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
