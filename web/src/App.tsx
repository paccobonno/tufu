import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import { supabase } from './lib/supabase'
import { ProfileContext, type Profile } from './lib/session'
import Layout from './components/Layout'
import AdminLayout from './components/AdminLayout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Live from './pages/Live'
import Missions from './pages/Missions'
import Fleet from './pages/Fleet'
import VehicleDetail from './pages/VehicleDetail'
import Drivers from './pages/Drivers'
import Fuel from './pages/Fuel'
import Billing from './pages/Billing'
import Subcontracting from './pages/Subcontracting'
import Reports from './pages/Reports'
import Settings from './pages/Settings'
import Requests from './pages/Requests'
import Market from './pages/Market'
import Optimisation from './pages/Optimisation'
import Subscription from './pages/Subscription'
import Support from './pages/Support'
import PayLink from './pages/PayLink'
import PayResult from './pages/PayResult'
import AdminOverview from './pages/admin/Overview'
import AdminTenants from './pages/admin/Tenants'
import AdminPayments from './pages/admin/Payments'
import AdminPlans from './pages/admin/Plans'
import AdminMarket from './pages/admin/Market'
import AdminSupport from './pages/admin/SupportAdmin'
import AdminAgent from './pages/admin/Agent'
import AdminDev from './pages/admin/Dev'
import AdminAudit from './pages/admin/Audit'
import AdminTenantDetail from './pages/admin/TenantDetail'
import AdminLeads from './pages/admin/Leads'
import AdminGateways from './pages/admin/Gateways'
import AdminAutomations from './pages/admin/Automations'
import AdminReliability from './pages/admin/Reliability'
import AdminSatisfaction from './pages/admin/Satisfaction'
import Clients from './pages/Clients'
import ClientOrders from './pages/ClientOrders'
import Onboarding from './pages/Onboarding'
import SetPassword from './pages/SetPassword'
import MfaGate from './components/MfaGate'
import PlanGate from './components/PlanGate'

export default function App() {
  const loc = useLocation()
  // Pages publiques de paiement : accessibles sans connexion (clients des sociétés TUFU)
  if (loc.pathname.startsWith('/pay/')) {
    return (
      <Routes>
        <Route path="/pay/result" element={<PayResult />} />
        <Route path="/pay/:token" element={<PayLink />} />
      </Routes>
    )
  }
  return <Private />
}

function Private() {
  const { t } = useTranslation()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [isAdmin, setIsAdmin] = useState(false)
  const [suspended, setSuspended] = useState(false)
  const [reload, setReload] = useState(0)
  const [setPw, setSetPw] = useState(() => sessionStorage.getItem('tufu-setpw') === '1')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) { setProfile(session === null ? null : undefined); return }
    (async () => {
      const [{ data: p }, { data: a }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle(),
        supabase.rpc('am_platform_admin'), // la double authentification est demandée ensuite par MfaGate
      ])
      // Par identifiant : un administrateur de la plateforme voit toutes les sociétés
      const { data: c } = p ? await supabase.from('companies').select('status').eq('id', p.company_id).maybeSingle() : { data: null }
      setIsAdmin(!!a); setSuspended(c?.status === 'suspended'); setProfile((p as Profile | null) ?? null)
    })()
  }, [session, reload])
  // Nom modifié dans Paramètres : le menu se met à jour sans recharger la page
  useEffect(() => { const f = () => setReload((n) => n + 1); addEventListener('tufu-profile', f); return () => removeEventListener('tufu-profile', f) }, [])

  if (session === undefined || (session && profile === undefined)) return <p className="center">{t('common.loading')}</p>
  if (!session) return <Login />
  if (setPw) return <SetPassword onDone={() => { sessionStorage.removeItem('tufu-setpw'); setSetPw(false) }} />

  const admin = isAdmin ? (
    <Route path="/admin" element={<MfaGate><AdminLayout hasApp={!!profile && profile.role !== 'driver'} /></MfaGate>}>
      <Route index element={<AdminOverview />} />
      <Route path="tenants" element={<AdminTenants />} />
      <Route path="tenants/:id" element={<AdminTenantDetail />} />
      <Route path="leads" element={<AdminLeads />} />
      <Route path="gateways" element={<AdminGateways />} />
      <Route path="automations" element={<AdminAutomations />} />
      <Route path="security" element={<AdminReliability />} />
      <Route path="satisfaction" element={<AdminSatisfaction />} />
      <Route path="payments" element={<AdminPayments />} />
      <Route path="plans" element={<AdminPlans />} />
      <Route path="market" element={<AdminMarket />} />
      <Route path="support" element={<AdminSupport />} />
      <Route path="agent" element={<AdminAgent />} />
      <Route path="dev" element={<AdminDev />} />
      <Route path="audit" element={<AdminAudit />} />
    </Route>
  ) : null

  // Nouveau compte sans société : il crée la sienne (essai gratuit)
  if (!profile && !isAdmin) return <Onboarding onDone={() => { setProfile(undefined); setReload((n) => n + 1) }} />

  const noApp = !profile || !profile.active || profile.role === 'driver'
  if (noApp && !isAdmin) {
    return (
      <div className="login"><div className="card">
        <p>{t(profile && !profile.active ? 'role.disabled' : 'role.driverWeb')}</p>
        <button className="btn" onClick={() => supabase.auth.signOut()}>{t('auth.logout')}</button>
      </div></div>
    )
  }
  if (noApp) return (
    <Routes>{admin}
      {!profile && <Route path="/start" element={<Onboarding onDone={() => { setProfile(undefined); setReload((n) => n + 1); window.history.replaceState(null, '', '/') }} />} />}
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  )

  // Société suspendue : seul le propriétaire accède à la page Abonnement pour régulariser
  if (suspended) {
    return profile!.role === 'owner'
      ? <ProfileContext.Provider value={profile!}><main style={{ maxWidth: 1100, margin: 'auto' }}><Subscription /></main></ProfileContext.Provider>
      : <div className="login"><div className="card"><p>{t('subs.suspended')}</p><button className="btn" onClick={() => supabase.auth.signOut()}>{t('auth.logout')}</button></div></div>
  }

  const ownerOnly = (el: ReactNode) => (profile!.role === 'owner' ? el : <Navigate to="/" replace />)
  return (
    <ProfileContext.Provider value={profile!}>
      <Routes>
        {admin}
        <Route element={<Layout isAdmin={isAdmin} />}>
          <Route index element={<Dashboard />} />
          <Route path="live" element={<PlanGate feature="live"><Live /></PlanGate>} />
          <Route path="missions" element={<Missions />} />
          <Route path="clients" element={<Clients />} />
          <Route path="orders" element={<ClientOrders />} />
          <Route path="orders/:id" element={<ClientOrders />} />
          <Route path="clients/:id" element={<Clients />} />
          <Route path="fleet" element={<PlanGate feature="fleet"><Fleet /></PlanGate>} />
          <Route path="fleet/:id" element={<PlanGate feature="fleet"><VehicleDetail /></PlanGate>} />
          <Route path="drivers" element={<Drivers />} />
          <Route path="fuel" element={<PlanGate feature="fuel"><Fuel /></PlanGate>} />
          <Route path="billing" element={ownerOnly(<PlanGate feature="billing"><Billing /></PlanGate>)} />
          <Route path="subcontracting" element={<Subcontracting />} />
          <Route path="requests" element={<Requests />} />
          <Route path="market" element={<PlanGate feature="market"><Market /></PlanGate>} />
          <Route path="optim" element={<PlanGate feature="optim"><Optimisation /></PlanGate>} />
          <Route path="support" element={<Support />} />
          <Route path="reports" element={ownerOnly(<Reports />)} />
          <Route path="subscription" element={ownerOnly(<Subscription />)} />
          <Route path="settings" element={ownerOnly(<Settings />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </ProfileContext.Provider>
  )
}
