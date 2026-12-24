import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { day, locale, money } from '../lib/i18n'
import Icon from './Icon'

interface Notif { id: string; kind: string; tone: 'info' | 'good' | 'warn' | 'bad'; params: Record<string, string | number>; link: string | null; read_at: string | null; created_at: string }

/** Icône selon la famille de l'événement. */
const iconFor = (k: string) =>
  /^mission_doc/.test(k) ? 'docs' : /^mission/.test(k) ? 'missions' : /^paper/.test(k) ? 'fleet' : /^license/.test(k) ? 'drivers' : /^deletion/.test(k) ? 'requests'
    : /^deal/.test(k) ? 'market' : /^invoice/.test(k) ? 'billing' : /ticket/.test(k) ? 'support' : /^(sub|trial|account)|payment/.test(k) ? 'subscription'
      : /^p_company/.test(k) ? 'company' : /^p_lead/.test(k) ? 'clients' : 'bell'

function ago(iso: string) {
  const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  const f = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto', style: 'short' })
  if (s > -60) return f.format(0, 'minute')
  if (s > -3600) return f.format(Math.round(s / 60), 'minute')
  if (s > -86400) return f.format(Math.round(s / 3600), 'hour')
  if (s > -7 * 86400) return f.format(Math.round(s / 86400), 'day')
  return day(iso)
}

/**
 * Cloche de notifications. Le contenu dépend du compte : la base n'envoie à chacun que ce qui concerne son rôle
 * (migration 0016). scope « app » = espace société, « platform » = portail TUFU.
 */
export default function NotificationBell({ scope = 'app' }: { scope?: 'app' | 'platform' }) {
  const { t } = useTranslation()
  const go = useNavigate()
  const [rows, setRows] = useState<Notif[]>([])
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('notifications').select('id, kind, tone, params, link, read_at, created_at')
      .eq('scope', scope).order('created_at', { ascending: false }).limit(50)
    setFailed(!!error)
    if (!error) setRows((data ?? []) as Notif[])
  }, [scope])

  // Temps réel, avec une vérification régulière en secours (réseau coupé, onglet en veille)
  useEffect(() => {
    load()
    const ch = supabase.channel(`notifications-${scope}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => { load() })
      .subscribe()
    const timer = setInterval(load, 60_000)
    const onShow = () => { if (!document.hidden) load() }
    document.addEventListener('visibilitychange', onShow)
    return () => { supabase.removeChannel(ch); clearInterval(timer); document.removeEventListener('visibilitychange', onShow) }
  }, [load, scope])

  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    addEventListener('pointerdown', out); addEventListener('keydown', key)
    return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', key) }
  }, [open])

  const unread = rows.filter((n) => !n.read_at).length
  const markRead = async (ids: string[] | null) => {
    const now = new Date().toISOString()
    setRows((p) => p.map((n) => (!n.read_at && (!ids || ids.includes(n.id)) ? { ...n, read_at: now } : n)))
    const { error } = await supabase.rpc('mark_notifications_read', { p_scope: scope, p_ids: ids })
    if (error) load()
  }
  const pick = (n: Notif) => {
    if (!n.read_at) markRead([n.id])
    setOpen(false)
    if (n.link) go(n.link)
  }
  const text = (n: Notif) => {
    const p: Record<string, string | number> = { ...n.params }
    if (p.date) p.date = day(String(p.date))
    if (p.amount != null) p.amount = `${money(Number(p.amount))} ${p.currency ?? 'MAD'}`
    if (p.paper) p.paper = t(`f.${p.paper}`)
    // isolation du sens d'écriture : une immatriculation ou une référence reste lisible dans une phrase en arabe
    for (const k in p) p[k] = `\u2068${p[k]}\u2069`
    return t(`nt.${n.kind}`, p)
  }

  return (
    <div className="nbell" ref={box}>
      <button ref={btn} className="nbtn" aria-haspopup="true" aria-expanded={open} title={t('nt.title')}
        aria-label={unread ? `${t('nt.title')} (${unread})` : t('nt.title')} onClick={() => { setOpen(!open); if (!open) load() }}>
        <Icon name="bell" />
        {unread > 0 && <span className="nbdg" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <section className="npop" aria-label={t('nt.title')}>
          <div className="nhead"><h2>{t('nt.title')}</h2>{unread > 0 && <button className="lnk" onClick={() => markRead(null)}>{t('nt.readAll')}</button>}</div>
          {failed ? <p className="nempty">{t('nt.unavailable')}</p> : !rows.length ? <p className="nempty">{t('nt.none')}</p> : (
            <ul>
              {rows.map((n) => (
                <li key={n.id}>
                  <button className={`nrow${n.read_at ? '' : ' new'}`} onClick={() => pick(n)}>
                    <span className={`nic ${n.tone}`}><Icon name={iconFor(n.kind)} size={18} /></span>
                    <span className="ntx">{text(n)}{n.params.reason ? <em>{n.params.reason}</em> : null}<small>{ago(n.created_at)}</small></span>
                    {!n.read_at && <i className="ndot" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
