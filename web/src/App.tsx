import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import { supabase } from './lib/supabase'
import { ProfileContext, type Profile } from './lib/session'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Live from './pages/Live'
import Missions from './pages/Missions'
import Fleet from './pages/Fleet'
import Drivers from './pages/Drivers'
import Fuel from './pages/Fuel'
import Billing from './pages/Billing'
import Subcontracting from './pages/Subcontracting'
import Reports from './pages/Reports'
import Settings from './pages/Settings'
import VehicleDetail from './pages/VehicleDetail'
import Requests from './pages/Requests'
import Market from './pages/Market'
import Optimisation from './pages/Optimisation'

export default function App() {
  const { t } = useTranslation()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) { setProfile(session === null ? null : undefined); return }
    supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setProfile((data as Profile | null) ?? null))
  }, [session])

  if (session === undefined || (session && profile === undefined)) return <p className="center">{t('common.loading')}</p>
  if (!session) return <Login />
  if (!profile || !profile.active || profile.role === 'driver') {
    return (
      <div className="login"><div className="card">
        <p>{t('role.driverWeb')}</p>
        <button className="btn" onClick={() => supabase.auth.signOut()}>{t('auth.logout')}</button>
      </div></div>
    )
  }

  const ownerOnly = (el: ReactNode) => (profile.role === 'owner' ? el : <Navigate to="/" replace />)

  return (
    <ProfileContext.Provider value={profile}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="live" element={<Live />} />
          <Route path="missions" element={<Missions />} />
          <Route path="fleet" element={<Fleet />} />
          <Route path="fleet/:id" element={<VehicleDetail />} />
          <Route path="billing" element={<Billing />} />
          <Route path="requests" element={<Requests />} />
          <Route path="market" element={<Market />} />
          <Route path="optim" element={<Optimisation />} />
          <Route path="drivers" element={<Drivers />} />
          <Route path="fuel" element={<Fuel />} />
          <Route path="subcontracting" element={<Subcontracting />} />
          <Route path="reports" element={ownerOnly(<Reports />)} />
          <Route path="settings" element={ownerOnly(<Settings />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </ProfileContext.Provider>
  )
}
