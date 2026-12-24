import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { LANGS } from '../lib/i18n'
import Logo from './Logo'
import Icon from './Icon'
import NotificationBell from './NotificationBell'

const NAV: [string, string, string][] = [
  ['/admin', 'admin.overview', 'dashboard'], ['/admin/tenants', 'admin.tenants', 'company'], ['/admin/leads', 'admin.leads', 'drivers'],
  ['/admin/payments', 'admin.payments', 'billing'], ['/admin/gateways', 'admin.gateways', 'subscription'],
  ['/admin/plans', 'admin.plans', 'tag'], ['/admin/market', 'admin.market', 'market'], ['/admin/support', 'admin.support', 'requests'],
  ['/admin/automations', 'admin.automations', 'support'], ['/admin/satisfaction', 'admin.satisfaction', 'requests'],
  ['/admin/agent', 'admin.agent', 'optim'], ['/admin/dev', 'admin.dev', 'reports'], ['/admin/security', 'admin.security', 'settings'], ['/admin/audit', 'admin.audit', 'bell'],
]

export default function AdminLayout({ hasApp }: { hasApp: boolean }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  return (
    <>
      <header className="top">
        <button className="ham" aria-label={t('common.menu')} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="menu" /></button>
        <Logo /><b className="note ptl" style={{ color: "#04140d" }}>{t("admin.portal")}</b>
        <select aria-label={t('common.language')} value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
          {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
        <NotificationBell scope="platform" />
      </header>
      <div className="shell">
        <nav className={`side${open ? ' open' : ''}`} aria-label={t('common.menu')}>
          {NAV.map(([to, key, icon]) => (
            <NavLink key={to} to={to} end={to === '/admin'} title={t(key)}><Icon name={icon} /><span className="lab">{t(key)}</span></NavLink>
          ))}
          <div className="me">
            <div><b>{t('admin.portal')}</b>{hasApp ? <small><a href="/">{t('admin.backToApp')}</a></small> : <small><a href="/start">{t('admin.createSpace')}</a></small>}</div>
            <button className="out" onClick={() => supabase.auth.signOut()} aria-label={t('auth.logout')} title={t('auth.logout')}><Icon name="logout" size={20} /></button>
          </div>
        </nav>
        {open && <div className="bd" onClick={() => setOpen(false)} />}
        <main><Outlet /></main>
      </div>
    </>
  )
}
