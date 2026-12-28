import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import Logo from './Logo'
import Icon from './Icon'
import TopBar from './TopBar'

const NAV: [string, string, string][] = [
  ['/admin', 'admin.overview', 'dashboard'], ['/admin/tenants', 'admin.tenants', 'company'], ['/admin/leads', 'admin.leads', 'drivers'],
  ['/admin/payments', 'admin.payments', 'billing'], ['/admin/gateways', 'admin.gateways', 'subscription'],
  ['/admin/plans', 'admin.plans', 'tag'], ['/admin/market', 'admin.market', 'market'], ['/admin/support', 'admin.support', 'requests'],
  ['/admin/automations', 'admin.automations', 'support'], ['/admin/satisfaction', 'admin.satisfaction', 'requests'],
  ['/admin/agent', 'admin.agent', 'optim'], ['/admin/dev', 'admin.dev', 'reports'], ['/admin/security', 'admin.security', 'settings'], ['/admin/audit', 'admin.audit', 'bell'],
]

/** Titres trop longs pour le menu. */
const SHORT: Record<string, string> = { 'admin.payments': 'admin.nav.payments', 'admin.market': 'admin.nav.market' }

export default function AdminLayout({ hasApp }: { hasApp: boolean }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  // Demandes de changement d'offre en attente : pastille dans le menu
  const [waiting, setWaiting] = useState(0)
  useEffect(() => {
    const f = () => { supabase.from('plan_changes').select('id').eq('status', 'pending').then(({ data }) => setWaiting(data?.length ?? 0)) }
    f()
    addEventListener('tufu-refresh', f); addEventListener('tufu-plan-requests', f)
    return () => { removeEventListener('tufu-refresh', f); removeEventListener('tufu-plan-requests', f) }
  }, [])
  return (
    <>
      <div className="shell">
        <nav className={`side${open ? ' open' : ''}`} aria-label={t('common.menu')}>
          <div className="shead"><Logo tagline /></div>
          {NAV.map(([to, key, icon]) => (
            <NavLink key={to} to={to} end={to === '/admin'} title={t(key)}><Icon name={icon} /><span className="lab">{t(SHORT[key] ?? key)}</span>{key === 'admin.payments' && waiting > 0 && <span className="bdg">{waiting}</span>}</NavLink>
          ))}
          <div className="me">
            <div><b>{t('admin.portal')}</b>{hasApp ? <small><a href="/">{t('admin.backToApp')}</a></small> : <small><a href="/start">{t('admin.createSpace')}</a></small>}</div>
            <button className="out" onClick={() => supabase.auth.signOut()} aria-label={t('auth.logout')} title={t('auth.logout')}><Icon name="logout" size={20} /></button>
          </div>
          <div className="struck" aria-hidden="true" />
        </nav>
        {open && <div className="bd" onClick={() => setOpen(false)} />}
        <div className="page">
          <TopBar open={open} onMenu={() => setOpen(!open)} scope="platform" />
          <main><Outlet /></main>
        </div>
      </div>
    </>
  )
}
