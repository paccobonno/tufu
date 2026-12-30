import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useProfile } from '../lib/session'
import { day, money } from '../lib/i18n'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { POST_FIELDS, today } from '../lib/entities'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'
import { friendlyError } from '../lib/errors'
import { cash } from '../lib/bills'

interface Post { id: string; company_id: string; company_name: string; type: 'request' | 'offer'; origin: string; destination: string; ready_date: string; vehicle_kind: string; capacity: string | null; price: number | null; note: string | null; status: 'open' | 'closed' }
interface Deal { id: string; post_id: string; from_company_id: string; from_company_name: string; price: number; message: string | null; status: 'sent' | 'accepted' | 'declined' }

export default function Market() {
  const { t } = useTranslation()
  const me = useProfile()
  const [tab, setTab] = useState<'all' | 'mine' | 'deals'>('all')
  const [posts, setPosts] = useState<Post[]>([])
  const [deals, setDeals] = useState<Deal[]>([])
  const [form, setForm] = useState<Record<string, unknown> | null>(null)
  const [proposing, setProposing] = useState<Post | null>(null)
  const [msg, setMsg] = useState('')
  const [accepting, setAccepting] = useState<Deal | null>(null)
  const [offer, setOffer] = useState(0)
  const [rate, setRate] = useState<number | null>(null)
  const [cur, setCur] = useState('MAD')
  const { pending, reloadPending } = usePending('freight_posts')

  const load = async () => {
    const [{ data: p }, { data: d }] = await Promise.all([
      supabase.from('freight_posts').select('*').order('ready_date'),
      supabase.from('freight_deals').select('*').order('created_at', { ascending: false }),
    ])
    setPosts((p ?? []) as Post[]); setDeals((d ?? []) as Deal[])
  }
  useEffect(() => {
    supabase.from('platform_settings').select('commission_pct').maybeSingle().then(({ data }) => { if (data) setRate(Number(data.commission_pct)) })
    supabase.from('companies').select('currency').eq('id', me.company_id).maybeSingle().then(({ data }) => { if (data) setCur(data.currency) })
  }, [me.company_id])
  useEffect(() => {
    load()
    const ch = supabase.channel('market')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'freight_posts' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'freight_deals' }, load).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  const mine = (p: Post) => p.company_id === me.company_id
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 3000) }
  const propose = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const { error } = await supabase.from('freight_deals').insert({ post_id: proposing!.id, price: Number(f.get('price')), message: String(f.get('message') || '') || null })
    setProposing(null); flash(error ? friendlyError(error).message : t('market.sent')); load()
  }
  /** Même calcul que la base : pourcentage du prix, arrondi au centime. */
  const fee = (price: number) => (rate ? t('market.feeNote', { pct: rate, amount: cash(Math.round(price * rate) / 100, cur) }) : '')
  const accept = async (id: string) => {
    setAccepting(null)
    const { error } = await supabase.rpc('accept_deal', { deal: id })
    flash(error ? friendlyError(error).message : t('market.acceptedOk')); load()
  }
  const decline = async (id: string) => { await supabase.from('freight_deals').update({ status: 'declined' }).eq('id', id); load() }

  const incoming = deals.filter((d) => posts.some((p) => p.id === d.post_id && mine(p)))
  const outgoing = deals.filter((d) => d.from_company_id === me.company_id)
  const newCount = incoming.filter((d) => d.status === 'sent').length
  const list = tab === 'mine' ? posts.filter(mine) : posts
  const postOf = (id: string) => posts.find((p) => p.id === id)
  const dealText = (d: Deal) => { const p = postOf(d.post_id); return [d.from_company_name, p?.company_name, p?.origin, p?.destination, d.message] }
  const dealSt = { of: (d: Deal) => d.status, keys: ['sent', 'accepted', 'declined'], label: (k: string) => t(k === 'sent' ? 'market.status_sent' : `market.${k}`) }
  const inList = usePaged(incoming, dealText, '', dealSt), outList = usePaged(outgoing, dealText, '', dealSt)
  const postList = usePaged(list, (p) => [p.origin, p.destination, p.company_name, p.capacity, p.note, t(`market.${p.type}`)], '',
    { of: (p) => (p.status === 'closed' ? 'closed' : 'open'), keys: ['open', 'closed'], label: (k) => t(k === 'open' ? 'tk.open' : 'market.closed') })
  const dealTable = (list: typeof inList, incomingView: boolean) => (<>
    {list.tools}
    <table className="stack">
      <thead><tr><th>{t('market.company')}</th><th>{t('f.origin')}</th><th>{t('f.destination')}</th><th className="num">{t('f.price')}</th><th>{t('market.message')}</th><th>{t('f.status')}</th></tr></thead>
      <tbody>
        {list.view.map((d) => { const p = postOf(d.post_id); return (
          <tr key={d.id}>
            <td data-l={t('market.company')}><b>{incomingView ? d.from_company_name : p?.company_name}</b></td><td data-l={t('f.origin')}>{p?.origin}</td><td data-l={t('f.destination')}>{p?.destination}</td>
            <td data-l={t('f.price')} className="num">{money(d.price)}</td><td data-l={t('market.message')}>{d.message ?? ''}</td>
            <td data-l={t('f.status')}>{incomingView && d.status === 'sent'
              ? <span className="acts"><button className="btn em sm" onClick={() => setAccepting(d)}>{t('market.accept')}</button><button className="btn ghost sm" onClick={() => decline(d.id)}>{t('market.decline')}</button></span>
              : <Chip tone={d.status === 'accepted' ? 'ok' : d.status === 'declined' ? 'bad' : 'planned'}>{t(d.status === 'sent' ? 'market.status_sent' : `market.${d.status}`)}</Chip>}</td>
          </tr>) })}
        {!list.view.length && <tr><td colSpan={6}>{list.none}</td></tr>}
      </tbody>
    </table>
    {list.pager}
  </>)

  return (
    <>
      <PageHead title={t('nav.market')} sub={t('market.subtitle')}>
        <button className="btn em" onClick={() => setForm({ type: 'offer', ready_date: today(), vehicle_kind: 'truck' })}><Icon name="plus" size={18} /> {t('market.post')}</button>
      </PageHead>
      {msg && <p className="note">{msg}</p>}
      <div className="tabs" role="tablist">
        {(['all', 'mine', 'deals'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`market.${k}`)}{k === 'deals' && newCount > 0 && <span className="bdg">{newCount}</span>}</button>
        ))}
      </div>
      {tab === 'deals' ? (
        <>
          <div className="card scroll"><h2>{t('market.incoming')}</h2>{dealTable(inList, true)}</div>
          <div className="card scroll" style={{ marginTop: 16 }}><h2>{t('market.outgoing')}</h2>{dealTable(outList, false)}</div>
        </>
      ) : (<>
        {postList.tools}
        <div className="mgrid">
          {postList.view.map((p) => {
            const n = deals.filter((d) => d.post_id === p.id && mine(p)).length
            const sent = deals.some((d) => d.post_id === p.id && d.from_company_id === me.company_id)
            return (
              <article key={p.id} className={`mc2 ${p.type}`}>
                <div className="mtop"><Chip tone={p.type === 'offer' ? 'en_route' : 'planned'}>{t(`market.${p.type}`)}</Chip>{p.status === 'closed' && <Chip tone="delivered">{t('market.closed')}</Chip>}</div>
                <h3>{p.origin} → {p.destination}</h3>
                <p>{day(p.ready_date)} · {t(`kind.${p.vehicle_kind}`)}{p.capacity ? ` · ${p.capacity}` : ''}</p>
                {p.note && <p className="note">{p.note}</p>}
                <div className="mbot">
                  <span><b>{p.price ? `${money(p.price)} DH` : '—'}</b><small>{p.company_name}</small></span>
                  {mine(p)
                    ? <span className="acts"><button className="btn ghost sm" onClick={() => setTab('deals')}>{n} · {t('market.deals')}</button><RowActions table="freight_posts" id={p.id} label={`${p.origin} → ${p.destination}`} pending={pending} onEdit={() => setForm(p as unknown as Record<string, unknown>)} onChanged={() => { load(); reloadPending() }} /></span>
                    : p.status === 'open' && (sent ? <Chip tone="planned">{t('market.status_sent')}</Chip> : <button className="btn em sm" onClick={() => { setProposing(p); setOffer(Number(p.price) || 0) }}>{t('market.propose')}</button>)}
                </div>
              </article>
            )
          })}
          {!postList.view.length && <p>{postList.none}</p>}
        </div>
        {postList.pager}
      </>)}
      {form && <EntityForm table="freight_posts" fields={POST_FIELDS} initial={form} title={form.id ? t('crud.edit') : t('market.post')} onClose={() => setForm(null)} onSaved={load} />}
      {accepting && (
        <div className="ov" onClick={(e) => e.target === e.currentTarget && setAccepting(null)}>
          <div className="dlg sm" role="dialog" aria-label={t('market.accept')}>
            <h2>{t('market.acceptTitle', { company: accepting.from_company_name })}</h2>
            <p><b>{postOf(accepting.post_id)?.origin} → {postOf(accepting.post_id)?.destination}</b> · {cash(Number(accepting.price), cur)}</p>
            {!!rate && Number(accepting.price) > 0 && <p className="ann">{fee(Number(accepting.price))}</p>}
            <div className="row"><button className="btn ghost" onClick={() => setAccepting(null)}>{t('common.cancel')}</button><button className="btn em" onClick={() => accept(accepting.id)}>{t('market.accept')}</button></div>
          </div>
        </div>
      )}
      {proposing && (
        <div className="ov" onClick={(e) => e.target === e.currentTarget && setProposing(null)}>
          <form className="dlg" onSubmit={propose}>
            <h2>{t('market.propose')}</h2>
            <p><b>{proposing.origin} → {proposing.destination}</b> · {day(proposing.ready_date)} · {proposing.company_name}</p>
            <div className="fg">
              <label>{t('market.yourPrice')}<input name="price" type="number" min="0" required value={offer || ''} onChange={(e) => setOffer(Number(e.target.value))} /></label>
              <label className="w">{t('market.message')}<input name="message" maxLength={160} /></label>
            </div>
            {!!rate && offer > 0 && <p className="ann">{t('market.feeIf')} {fee(offer)}</p>}
            <div className="row"><button type="button" className="btn ghost" onClick={() => setProposing(null)}>{t('common.cancel')}</button><button className="btn em">{t('market.propose')}</button></div>
          </form>
        </div>
      )}
    </>
  )
}
