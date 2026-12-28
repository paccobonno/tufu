import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { supabase } from './supabase'

export interface MyPlan { id: string; name: string; status: string; features: string[]; vehicle_limit: number | null; user_limit: number | null }
/** Rubriques du menu qui dépendent de l'offre. */
export const FEATURE_ROUTES = ['live', 'fleet', 'fuel', 'billing', 'market', 'optim']

/** Fonction incluse ? Tout est ouvert pendant l'essai, ou tant que l'offre n'est pas connue (la base garde le dernier mot). */
export const allows = (p: MyPlan | null, f: string) => !p || p.status === 'trial' || !FEATURE_ROUTES.includes(f) || p.features.includes(f)

/** Offre de la société, relue à chaque changement de page et à chaque nouvelle notification. */
export function useMyPlan(key: string) {
  const [plan, setPlan] = useState<MyPlan | null>(null)
  const load = useCallback(() => { supabase.rpc('my_plan').then(({ data, error }) => { if (!error) setPlan((data as MyPlan | null) ?? null) }) }, [])
  useEffect(() => { load() }, [load, key])
  useEffect(() => { addEventListener('tufu-refresh', load); return () => removeEventListener('tufu-refresh', load) }, [load])
  return plan
}
export const usePlan = () => useOutletContext<{ plan: MyPlan | null } | null>()?.plan ?? null

export interface PlanChange {
  id: string; company_id: string; from_plan: string; to_plan: string; timing: 'now' | 'next'; status: 'pending' | 'approved' | 'applied' | 'rejected' | 'cancelled'
  note: string | null; admin_note: string | null; effective_on: string | null; amount: number | null; currency: string | null; created_at: string
}
export interface Quote { from: string; to: string; currency: string; difference: number; effect: 'none' | 'update' | 'invoice' | 'credit'; next_date: string; vehicles: number; users: number; drivers: number; vehicle_limit: number | null; user_limit: number | null; fits: boolean }
export const changeTone = (s: PlanChange['status']) => (s === 'pending' ? 'warn' : s === 'approved' ? 'planned' : s === 'applied' ? 'ok' : s === 'rejected' ? 'bad' : 'delivered')
