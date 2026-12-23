import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { LANGS } from '../lib/i18n'
import { useProfile } from '../lib/session'
import Logo from './Logo'
import Icon from './Icon'
import { useSettings } from '../lib/settings'

const OPS: [string, string][] = [
  ['/', 'dashboard'], ['/live', 'live'], ['/missions', 'missions'], ['/fleet', 'fleet'],
  ['/drivers', 'drivers'], ['/fuel', 'fuel'], ['/billing', 'billing'], ['/subcontracting', 'subcontracting'],
]
const OWNER: [string, string][] = [['/reports', 'reports'], ['/settings', 'settings']]

export default function Layout() {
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
  ]
  const items = me.role === 'owner' ? [...OPS, ...addons, ...OWNER] : [...OPS, ...addons]
  const initials = me.full_name.split(' ').map((w) => w[0]).slice(0, 2).join('')

  return (
    <>
      <header className="top">
        <button className="ham" aria-label={t('common.menu')} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="menu" /></button>
        <Logo />
        <select aria-label={t('common.language')} value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
          {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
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
