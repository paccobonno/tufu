import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { LANGS } from '../lib/i18n'
import { useProfile } from '../lib/session'
import Logo from './Logo'
import Icon from './Icon'
import NotificationBell from './NotificationBell'
import { useSettings } from '../lib/settings'

const OPS: [string, string][] = [
  ['/', 'dashboard'], ['/live', 'live'], ['/missions', 'missions'], ['/clients', 'clients'], ['/orders', 'orders'], ['/fleet', 'fleet'],
  ['/drivers', 'drivers'], ['/fuel', 'fuel'], ['/subcontracting', 'subcontracting'],
]
const OWNER: [string, string][] = [['/reports', 'reports'], ['/subscription', 'subscription'], ['/settings', 'settings']]

export default function Layout({ isAdmin = false }: { isAdmin?: boolean }) {
  const { t, i18n } = useTranslation()
  const me = useProfile()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const { settings } = useSettings()
  const addons: [string, string][] = [
    ...(settings?.addon_market !== false ? [['/market', 'market'] as [string, string]] : []),
    ...(settings?.addon_optim !== false ? [['/optim', 'optim'] as [string, string]] : []),
    ['/requests', 'requests'],
    ['/support', 'support'],
  ]
  // Facturation : propriétaire uniquement, placée après Gasoil
  const ops: [string, string][] = me.role === 'owner' ? OPS.flatMap((x) => (x[0] === '/fuel' ? [x, ['/billing', 'billing'] as [string, string]] : [x])) : OPS
  const items = me.role === 'owner' ? [...ops, ...addons, ...OWNER] : [...ops, ...addons]
  const initials = me.full_name.split(' ').map((w) => w[0]).slice(0, 2).join('')

  return (
    <>
      <header className="top">
        <button className="ham" aria-label={t('common.menu')} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="menu" /></button>
        <Logo />
        <select aria-label={t('common.language')} value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
          {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
        <NotificationBell />
      </header>
      <div className="shell">
        <nav className={`side${open ? ' open' : ''}`} aria-label={t('common.menu')}>
          {items.map(([to, key]) => (
            <NavLink key={to} to={to} end={to === '/'} title={t(`nav.${key}`)} className={key === 'reports' || key === 'market' ? 'first-owner' : undefined}>
              <Icon name={key} />
              <span className="lab">{t(`nav.${key}`)}</span>
              {key === 'live' && <span className="dot" />}
            </NavLink>
          ))}
          {isAdmin && <NavLink to="/admin" title={t('admin.portal')}><Icon name="settings" /><span className="lab">{t('admin.portal')}</span></NavLink>}
          <div className="me" title={me.full_name}>
            <span className="av">{initials}</span>
            <div><b>{me.full_name}</b><small>{t(`role.${me.role}`)}</small></div>
            <button className="out" onClick={() => supabase.auth.signOut()} aria-label={t('auth.logout')} title={t('auth.logout')}><Icon name="logout" size={20} /></button>
          </div>
        </nav>
        {open && <div className="bd" onClick={() => setOpen(false)} />}
        <main><Outlet /></main>
      </div>
    </>
  )
}
