import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { LANGS } from '../lib/i18n'
import { applyTheme, currentTheme } from '../lib/theme'
import Icon from './Icon'
import Logo from './Logo'
import NotificationBell from './NotificationBell'

interface Hit { id: string; icon: string; title: string; sub: string; to: string }

/** Recherche globale : missions, ordres, clients, chauffeurs et véhicules (la RLS limite à la société). */
async function search(q: string): Promise<Hit[]> {
  // caractères réservés des filtres retirés
  const s = q.replace(/[,()%*\\":]/g, ' ').trim()
  if (s.length < 2) return []
  const like = `%${s}%`
  const [m, o, c, d, v] = await Promise.all([
    supabase.from('missions').select('id, ref, origin, destination').or(`ref.ilike.${like},origin.ilike.${like},destination.ilike.${like}`).order('planned_at', { ascending: false }).limit(5),
    supabase.from('client_orders').select('id, reference, label').ilike('reference', like).limit(3),
    supabase.from('clients').select('id, name, city').ilike('name', like).limit(4),
    supabase.from('drivers').select('id, full_name, phone').ilike('full_name', like).limit(4),
    supabase.from('vehicles').select('id, plate, model').ilike('plate', like).limit(4),
  ])
  return [
    ...(m.data ?? []).map((x) => ({ id: x.id, icon: 'missions', title: x.ref, sub: `${x.origin} → ${x.destination}`, to: `/missions?q=${encodeURIComponent(x.ref)}` })),
    ...(o.data ?? []).map((x) => ({ id: x.id, icon: 'orders', title: x.reference, sub: x.label ?? '', to: `/orders/${x.id}` })),
    ...(c.data ?? []).map((x) => ({ id: x.id, icon: 'clients', title: x.name, sub: x.city ?? '', to: `/clients/${x.id}` })),
    ...(d.data ?? []).map((x) => ({ id: x.id, icon: 'drivers', title: x.full_name, sub: x.phone ?? '', to: '/drivers' })),
    ...(v.data ?? []).map((x) => ({ id: x.id, icon: 'fleet', title: x.plate, sub: x.model ?? '', to: `/fleet/${x.id}` })),
  ]
}

function SearchBox() {
  const { t } = useTranslation()
  const go = useNavigate()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[] | null>(null)
  const box = useRef<HTMLFormElement>(null)
  // Texte d'aide plus court sur téléphone, pour ne jamais être coupé
  const [small, setSmall] = useState(() => matchMedia('(max-width:480px)').matches)
  useEffect(() => {
    const m = matchMedia('(max-width:480px)'), f = () => setSmall(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  useEffect(() => {
    let alive = true
    if (q.trim().length < 2) { setHits(null); return }
    const timer = setTimeout(() => { search(q).then((h) => { if (alive) setHits(h) }).catch(() => { if (alive) setHits([]) }) }, 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [q])
  useEffect(() => {
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setHits(null) }
    addEventListener('pointerdown', out)
    return () => removeEventListener('pointerdown', out)
  }, [])
  const open = (h: Hit) => { setQ(''); setHits(null); go(h.to) }
  return (
    <form className="gsearch" role="search" ref={box} onSubmit={(e) => { e.preventDefault(); if (hits?.[0]) open(hits[0]) }} onKeyDown={(e) => { if (e.key === 'Escape') setHits(null) }}>
      <Icon name="search" size={20} />
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(small ? 'dash.searchShort' : 'dash.search')} aria-label={t('dash.search')} />
      {hits && (
        <div className="ghits">
          {hits.map((h) => <button type="button" key={h.icon + h.id} onClick={() => open(h)}><span className="nic"><Icon name={h.icon} size={18} /></span><span><b><bdi>{h.title}</bdi></b><small>{h.sub}</small></span></button>)}
          {!hits.length && <p className="nempty">{t('dash.noResult')}</p>}
        </div>
      )}
    </form>
  )
}

/** Barre du haut, commune à l'espace société et au portail. */
export default function TopBar({ open, onMenu, scope = 'app' }: { open: boolean; onMenu: () => void; scope?: 'app' | 'platform' }) {
  const { t, i18n } = useTranslation()
  const [online, setOnline] = useState(navigator.onLine)
  const [theme, setTheme] = useState(currentTheme)
  useEffect(() => {
    const f = () => setOnline(navigator.onLine)
    addEventListener('online', f); addEventListener('offline', f)
    return () => { removeEventListener('online', f); removeEventListener('offline', f) }
  }, [])
  const flip = () => { const n = theme === 'dark' ? 'light' : 'dark'; applyTheme(n); setTheme(n) }
  return (
    <header className="top">
      <button className="ham" aria-label={t('common.menu')} aria-expanded={open} onClick={onMenu}><Icon name="menu" /></button>
      <div className="mlogo"><Logo /></div>
      {scope === 'app' ? <SearchBox /> : <b className="ptl">{t('admin.portal')}</b>}
      <span className="tsp" />
      <span className={`pill online${online ? '' : ' off'}`} role="status"><i />{t(online ? 'dash.online' : 'dash.offline')}</span>
      <NotificationBell scope={scope} />
      <button className="nbtn" onClick={flip} aria-label={t(theme === 'dark' ? 'dash.light' : 'dash.dark')} title={t(theme === 'dark' ? 'dash.light' : 'dash.dark')}><Icon name={theme === 'dark' ? 'moon' : 'sun'} /></button>
      <select aria-label={t('common.language')} value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
        {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </header>
  )
}
