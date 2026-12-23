import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { money } from '../../lib/i18n'
import Chip from '../../components/Chip'
import PageHead from '../../components/PageHead'

interface Post { id: string; company_name: string; type: string; origin: string; destination: string; status: string }
interface Deal { id: string; from_company_name: string; price: number; commission: number | null; status: string; created_at: string }

export default function AdminMarket() {
  const { t } = useTranslation()
  const [rate, setRate] = useState(3)
  const [posts, setPosts] = useState<Post[]>([])
  const [deals, setDeals] = useState<Deal[]>([])
  const [msg, setMsg] = useState('')
  const load = async () => {
    const { data: s } = await supabase.from('platform_settings').select('commission_pct').single(); if (s) setRate(Number(s.commission_pct))
    setPosts(((await supabase.from('freight_posts').select('*').order('created_at', { ascending: false }).limit(100)).data ?? []) as Post[])
    setDeals(((await supabase.from('freight_deals').select('*').eq('status', 'accepted').order('created_at', { ascending: false }).limit(100)).data ?? []) as Deal[])
  }
  useEffect(() => { load() }, [])
  const saveRate = async () => { const { error } = await supabase.from('platform_settings').update({ commission_pct: rate }).eq('id', true); setMsg(error ? error.message : t('settings.saved')) }
  const close = async (id: string) => { await supabase.from('freight_posts').update({ status: 'closed' }).eq('id', id); load() }
  return (
    <>
      <PageHead title={t('admin.market')} />
      <form className="card" style={{ marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); saveRate() }}>
        <div className="fg"><label>{t('market.rate')}<input type="number" min="0" max="20" step="0.5" value={rate} onChange={(e) => setRate(Number(e.target.value))} /></label></div>
        {msg && <p className="note">{msg}</p>}
        <div className="row"><button className="btn em">{t('common.save')}</button></div>
      </form>
      <div className="card scroll" style={{ marginBottom: 16 }}>
        <h2>{t('market.accepted')}</h2>
        <table className="stack"><thead><tr><th>{t('f.date')}</th><th>{t('market.company')}</th><th className="num">{t('f.amount')}</th><th className="num">{t('admin.commission')}</th></tr></thead>
          <tbody>{deals.map((d) => <tr key={d.id}><td data-l={t('f.date')}>{new Date(d.created_at).toLocaleDateString()}</td><td data-l={t('market.company')}>{d.from_company_name}</td><td data-l={t('f.amount')} className="num">{money(d.price)}</td><td data-l={t('admin.commission')} className="num"><b>{money(d.commission ?? 0)}</b></td></tr>)}
            {!deals.length && <tr><td colSpan={4}>{t('common.empty')}</td></tr>}</tbody></table>
      </div>
      <div className="card scroll">
        <h2>{t('nav.market')}</h2>
        <table className="stack"><thead><tr><th>{t('market.company')}</th><th>{t('f.origin')}</th><th>{t('f.destination')}</th><th>{t('f.type')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>{posts.map((p) => <tr key={p.id}><td data-l={t('market.company')}>{p.company_name}</td><td data-l={t('f.origin')}>{p.origin}</td><td data-l={t('f.destination')}>{p.destination}</td><td data-l={t('f.type')}>{t(`market.${p.type}`)}</td><td data-l={t('f.status')}><Chip tone={p.status === 'open' ? 'ok' : 'delivered'}>{p.status === 'open' ? t('tk.open') : t('market.closed')}</Chip></td><td>{p.status === 'open' && <button className="btn ghost sm" onClick={() => close(p.id)}>{t('market.hide')}</button>}</td></tr>)}</tbody></table>
      </div>
    </>
  )
}
