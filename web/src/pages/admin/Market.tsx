import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { day } from '../../lib/i18n'
import { friendlyError } from '../../lib/errors'
import { cash, feeFilter, feeState, type Bill, type Fee } from '../../lib/bills'
import { usePaged } from '../../lib/paged'
import { fetchAll } from '../../lib/data'
import Chip from '../../components/Chip'
import PageHead from '../../components/PageHead'

interface Post { id: string; company_name: string; type: string; origin: string; destination: string; status: string }

export default function AdminMarket() {
  const { t } = useTranslation()
  const [rate, setRate] = useState(3)
  const [posts, setPosts] = useState<Post[]>([])
  const [fees, setFees] = useState<Fee[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [waive, setWaive] = useState<Fee | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const load = async () => {
    const { data: s } = await supabase.from('platform_settings').select('commission_pct').single(); if (s) setRate(Number(s.commission_pct))
    setPosts(await fetchAll<Post>((a, b) => supabase.from('freight_posts').select('*').order('created_at', { ascending: false }).order('id').range(a, b)).catch(() => [] as Post[]))
const [f, b, n] = await Promise.all([
      fetchAll<Fee>((a, b) => supabase.from('platform_fees').select('*').order('created_at', { ascending: false }).order('id').range(a, b)).catch(() => [] as Fee[]),
      fetchAll<Bill>((a, b) => supabase.from('platform_invoices').select('*').order('created_at', { ascending: false }).order('id').range(a, b)).catch(() => [] as Bill[]),
      supabase.rpc('admin_tenants'),
    ])
    setFees(f); setBills(b)
    setNames(Object.fromEntries(((n.data ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name])))
  }
  useEffect(() => { load() }, [])
  const saveRate = async () => { const { error } = await supabase.from('platform_settings').update({ commission_pct: rate }).eq('id', true); setMsg(error ? error.message : t('settings.saved')) }
  const close = async (id: string) => { await supabase.from('freight_posts').update({ status: 'closed' }).eq('id', id); load() }
  const drop = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const { error } = await supabase.rpc('admin_waive_fee', { p_id: waive!.id, p_reason: String(new FormData(e.currentTarget).get('why')) })
    if (error) setErr(friendlyError(error).message); else { setWaive(null); load() }
  }
  const fl = usePaged(fees, (f) => [names[f.company_id], f.origin, f.destination, bills.find((x) => x.id === f.invoice_id)?.number], '', feeFilter(t, (f) => bills.find((x) => x.id === f.invoice_id))), ol = usePaged(posts, (p) => [p.company_name, p.origin, p.destination], '', { of: (p) => (p.status === 'open' ? 'open' : 'closed'), keys: ['open', 'closed'], label: (k) => t(k === 'open' ? 'tk.open' : 'market.closed') })
  return (
    <>
      <PageHead title={t('admin.market')} />
      <form className="card" style={{ marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); saveRate() }}>
        <div className="fg"><label>{t('market.rate')}<input type="number" min="0" max="20" step="0.5" value={rate} onChange={(e) => setRate(Number(e.target.value))} /></label></div>
        <p className="note">{t('market.rateHelp')}</p>
        {msg && <p className="note">{msg}</p>}
        <div className="row"><button className="btn em">{t('common.save')}</button></div>
      </form>
      <div className="card scroll" style={{ marginBottom: 16 }}>
        <h2>{t('bill.tab.fees')}</h2>
        {fl.tools}
        <table className="stack"><thead><tr><th>{t('f.date')}</th><th>{t('market.company')}</th><th>{t('bill.route')}</th><th className="num">{t('bill.dealPrice')}</th><th className="num">{t('bill.fee')}</th><th>{t('f.invoice')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>{fl.view.map((f) => { const b = bills.find((x) => x.id === f.invoice_id), [tone, key] = feeState(f, b); return (
            <tr key={f.id}><td data-l={t('f.date')}>{day(f.created_at)}</td><td data-l={t('market.company')}><b>{names[f.company_id] ?? '—'}</b><div className="note">{t(`bill.side.${f.side}`)}</div></td><td data-l={t('bill.route')}>{f.origin} → {f.destination}</td>
              <td data-l={t('bill.dealPrice')} className="num">{cash(Number(f.base), f.currency)}</td><td data-l={t('bill.fee')} className="num"><b>{cash(Number(f.amount), f.currency)}</b><div className="note">{Number(f.pct)} %</div></td>
              <td data-l={t('f.invoice')}><bdi dir="ltr">{b?.number ?? '—'}</bdi></td><td data-l={t('f.status')}><Chip tone={tone}>{t(key)}</Chip>{f.waive_reason && <div className="note">{f.waive_reason}</div>}</td>
              <td>{!f.waived_at && <span className="acts"><button className="btn ghost sm" onClick={() => { setWaive(f); setErr('') }}>{t('bill.waive')}</button></span>}</td></tr>) })}
            {!fl.view.length && <tr><td colSpan={8}>{fl.none}</td></tr>}</tbody></table>
        {fl.pager}
      </div>
      <div className="card scroll">
        <h2>{t('nav.market')}</h2>
        {ol.tools}
        <table className="stack"><thead><tr><th>{t('market.company')}</th><th>{t('f.origin')}</th><th>{t('f.destination')}</th><th>{t('f.type')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>{ol.view.map((p) => <tr key={p.id}><td data-l={t('market.company')}>{p.company_name}</td><td data-l={t('f.origin')}>{p.origin}</td><td data-l={t('f.destination')}>{p.destination}</td><td data-l={t('f.type')}>{t(`market.${p.type}`)}</td><td data-l={t('f.status')}><Chip tone={p.status === 'open' ? 'ok' : 'delivered'}>{p.status === 'open' ? t('tk.open') : t('market.closed')}</Chip></td><td>{p.status === 'open' && <button className="btn ghost sm" onClick={() => close(p.id)}>{t('market.hide')}</button>}</td></tr>)}{!ol.view.length && <tr><td colSpan={6}>{ol.none}</td></tr>}</tbody></table>
        {ol.pager}
      </div>
      {waive && (
        <div className="ov" onClick={(e) => e.target === e.currentTarget && setWaive(null)}>
          <form className="dlg sm" onSubmit={drop}>
            <h2>{t('bill.waive')} · {cash(Number(waive.amount), waive.currency)}</h2>
            <p>{names[waive.company_id]} · {waive.origin} → {waive.destination}</p>
            <p className="note">{t('bill.waiveHelp')}</p>
            <label>{t('bill.reason')}<textarea name="why" rows={2} required maxLength={300} /></label>
            {err && <p className="errbox" role="alert">{err}</p>}
            <div className="row"><button type="button" className="btn ghost" onClick={() => setWaive(null)}>{t('common.cancel')}</button><button className="btn danger">{t('bill.waive')}</button></div>
          </form>
        </div>
      )}
    </>
  )
}
