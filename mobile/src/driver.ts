import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Location from 'expo-location'
import { supabase } from './supabase'
import { getTrip, saveTrip, sendPosition, startTracking, stopTracking, type Trip } from './location'

export type Status = 'planned' | 'en_route' | 'paused' | 'delivered' | 'cancelled'
export interface Mission {
  id: string; ref: string; origin: string; destination: string; cargo: string | null; quantity: string | null; exit_controls?: string[] | null; seal_number?: string | null; cancel_reason?: string | null
  origin_lat: number | null; origin_lng: number | null; dest_lat: number | null; dest_lng: number | null
  status: Status; vehicle_id: string | null; company_id: string; planned_at: string; delivered_at: string | null
}
export interface Me { id: string; full_name: string; company_id: string; default_vehicle_id: string | null; license_category?: string | null; license_until?: string | null; cin?: string | null; cin_until?: string | null; medical_until?: string | null; pro_card_number?: string | null; pro_card_until?: string | null }
export interface Context { company: string | null; phone: string | null; clients: Record<string, string> }
export interface Vehicle { id: string; plate: string; model: string | null }
export interface Notif { id: string; kind: string; tone: string; params: Record<string, string | number>; read_at: string | null; created_at: string }
export interface Here { lat: number; lng: number; speed: number | null }
interface Saved { user: string; me: Me; missions: Mission[]; past: Mission[]; ctx: Context | null; vehicles: Vehicle[] }

const COLS = 'id, ref, origin, destination, cargo, quantity, exit_controls, seal_number, cancel_reason, origin_lat, origin_lng, dest_lat, dest_lng, status, vehicle_id, company_id, planned_at, delivered_at'
export const CACHE = 'tufu-last'

/** Tout ce que l'app sait du chauffeur. Sans réseau, les dernières données connues restent affichées. */
export function useDriver() {
  const [me, setMe] = useState<Me | null>(null)
  const [missions, setMissions] = useState<Mission[]>([]), [past, setPast] = useState<Mission[]>([])
  const [ctx, setCtx] = useState<Context | null>(null), [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [trip, setTrip] = useState<Trip | null>(null), [here, setHere] = useState<Here | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'notDriver'>('loading'), [offline, setOffline] = useState(false), [refreshing, setRefreshing] = useState(false)
  const lastSent = useRef(0), started = useRef(false)

  const load = useCallback(async () => {
    const { data: s, error: expired } = await supabase.auth.getSession()   // lue sur le téléphone ; en erreur si elle a expiré sans réseau
    const uid = s.session?.user?.id ?? ''
    if (!started.current) {
      started.current = true
      try {
        const c = JSON.parse((await AsyncStorage.getItem(CACHE)) ?? 'null') as Saved | null
        if (c && (c.user === uid || (!uid && expired))) { setMe(c.me); setMissions(c.missions); setPast(c.past); setCtx(c.ctx); setVehicles(c.vehicles); setTrip(await getTrip()); setState('ready') }
      } catch { /* cache illisible : on attend le réseau */ }
    }
    if (!uid) { setOffline(true); setState('ready'); return }
    const prof = await supabase.from('profiles').select('role, active').eq('id', uid).maybeSingle()
    // Une panne de réseau n'est pas un refus d'accès
    if (prof.error) { setOffline(true); setState((x) => (x === 'loading' ? 'ready' : x)); return }
    if (!prof.data || prof.data.role !== 'driver' || !prof.data.active) { await AsyncStorage.removeItem(CACHE); setState('notDriver'); return }
    const drv = await supabase.from('drivers').select('id, full_name, company_id, default_vehicle_id, license_category, license_until, cin, cin_until, medical_until, pro_card_number, pro_card_until').eq('user_id', uid).maybeSingle()
    if (drv.error) { setOffline(true); setState('ready'); return }
    const d = drv.data as Me | null
    if (!d) { setMe(null); setMissions([]); setPast([]); setOffline(false); setState('ready'); return }
    const [open, old, c, v] = await Promise.all([
      supabase.from('missions').select(COLS).eq('driver_id', d.id).in('status', ['en_route', 'paused', 'planned']).order('planned_at'),
      supabase.from('missions').select(COLS).eq('driver_id', d.id).in('status', ['delivered', 'cancelled']).order('planned_at', { ascending: false }).limit(60),
      supabase.rpc('driver_context'),
      supabase.from('vehicles').select('id, plate, model'),
    ])
    if (open.error) { setOffline(true); setState('ready'); return }
    const list = (open.data ?? []) as unknown as Mission[], done = (old.data ?? []) as unknown as Mission[]
    // La mission en cours d'abord, puis les suivantes par date
    list.sort((a, b) => Number(b.status !== 'planned') - Number(a.status !== 'planned'))
    const cx = c.error ? null : (c.data as Context | null), vs = (v.data ?? []) as Vehicle[]
    // Mission annulée, terminée ou confiée à un autre depuis le bureau : le partage de position s'arrête
    let tr = await getTrip()
    if (tr && !list.some((m) => m.id === tr!.missionId)) { await stopTracking().catch(() => {}); await saveTrip(null); tr = null }
    setMe(d); setMissions(list); if (!old.error) setPast(done); if (cx) setCtx(cx); if (!v.error) setVehicles(vs)
    setTrip(tr); setOffline(false); setState('ready')
    AsyncStorage.setItem(CACHE, JSON.stringify({ user: uid, me: d, missions: list, past: done.slice(0, 20), ctx: cx, vehicles: vs } satisfies Saved)).catch(() => {})
  }, [])
  const refresh = useCallback(async () => { setRefreshing(true); await load().catch(() => setOffline(true)); setRefreshing(false) }, [load])
  useEffect(() => {
    load().catch(() => { setOffline(true); setState((x) => (x === 'loading' ? 'ready' : x)) })
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') load().catch(() => setOffline(true)) })
    return () => sub.remove()
  }, [load])
  // Hors ligne : nouvel essai toutes les 20 s
  useEffect(() => { if (!offline) return; const t = setInterval(() => { load().catch(() => {}) }, 20_000); return () => clearInterval(t) }, [offline, load])

  // Pendant que l'app est ouverte : position et vitesse affichées, et envoi des positions en mode « écran allumé »
  useEffect(() => {
    if (!trip) { setHere(null); return }
    let sub: Location.LocationSubscription | null = null, off = false
    Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 4000, distanceInterval: 15 }, (l) => {
      setHere({ lat: l.coords.latitude, lng: l.coords.longitude, speed: l.coords.speed != null && l.coords.speed >= 0 ? Math.round(l.coords.speed * 3.6) : null })
      if (trip.mode === 'fg' && l.timestamp - lastSent.current > 5000) { lastSent.current = l.timestamp; sendPosition(l, trip).catch(() => {}) }
    }).then((s) => { if (off) s.remove(); else sub = s }).catch(() => {})
    return () => { off = true; sub?.remove() }
  }, [trip])

  /** Démarre la mission ; renvoie la clé du message d'erreur, ou null. */
  const launch = useCallback(async (m: Mission, mode: 'full' | 'fg'): Promise<string | null> => {
    if (!me) return 'err.network'
    const tr: Trip = { missionId: m.id, vehicleId: m.vehicle_id ?? me.default_vehicle_id ?? '', driverId: me.id, companyId: me.company_id, mode }
    if (!tr.vehicleId) return 'driver.noVehicle'
    const { error } = await supabase.from('missions').update({ status: 'en_route' }).eq('id', m.id)
    if (error) { load().catch(() => {}); return /mission_closed/.test(error.message) ? 'err.mission_closed' : 'err.network' }
    await saveTrip(tr)
    try { await startTracking() } catch { tr.mode = 'fg'; await saveTrip(tr) }   // sans « Toujours autoriser » : suivi écran allumé
    setTrip(tr); setMissions((l) => l.map((x) => (x.id === m.id ? { ...x, status: 'en_route' } : x)))
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).then((l) => sendPosition(l, tr)).catch(() => { /* réessayé au prochain point */ })
    load().catch(() => {})
    return null
  }, [me, load])

  const togglePause = useCallback(async (): Promise<string | null> => {
    if (!trip) return null
    const tr = { ...trip, paused: !trip.paused }, status: Status = tr.paused ? 'paused' : 'en_route'
    const { error } = await supabase.from('missions').update({ status }).eq('id', tr.missionId)
    if (error) return 'err.network'
    await saveTrip(tr); setTrip(tr); setMissions((l) => l.map((x) => (x.id === tr.missionId ? { ...x, status } : x)))
    return null
  }, [trip])

  /** Mission livrée et signée : fin du partage de position. */
  const finish = useCallback(async () => { await stopTracking().catch(() => {}); await saveTrip(null); setTrip(null); await load().catch(() => {}) }, [load])
  const signOut = useCallback(async () => { await stopTracking().catch(() => {}); await saveTrip(null); await AsyncStorage.removeItem(CACHE); await supabase.auth.signOut() }, [])

  return { me, missions, past, ctx, vehicles, trip, here, state, offline, refreshing, load, refresh, launch, togglePause, finish, signOut }
}
export type Driver = ReturnType<typeof useDriver>

/** Notifications du chauffeur : missions attribuées, modifiées ou annulées, échéance du permis (migration 0016). */
export function useNotifs(onNew: () => void) {
  const [rows, setRows] = useState<Notif[]>([]), [failed, setFailed] = useState(false)
  const latest = useRef<string | null>(null), fresh = useRef(onNew)
  fresh.current = onNew
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('notifications').select('id, kind, tone, params, read_at, created_at').eq('scope', 'app').order('created_at', { ascending: false }).limit(50)
    setFailed(!!error)
    if (error) return
    const list = (data ?? []) as Notif[], id = list[0]?.id ?? ''
    setRows(list)
    if (latest.current !== null && id && id !== latest.current) fresh.current()   // une nouveauté : les missions sont rechargées aussi
    latest.current = id
  }, [])
  useEffect(() => {
    load().catch(() => setFailed(true))
    const ch = supabase.channel('notifications-driver').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => { load().catch(() => {}) }).subscribe()
    const timer = setInterval(() => { load().catch(() => {}) }, 60_000)
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') load().catch(() => {}) })
    return () => { supabase.removeChannel(ch); clearInterval(timer); sub.remove() }
  }, [load])
  const unread = rows.filter((n) => !n.read_at).length
  const markRead = useCallback(async () => {
    const ids = rows.filter((n) => !n.read_at).map((n) => n.id)
    if (!ids.length) return
    const now = new Date().toISOString()
    setRows((p) => p.map((n) => (n.read_at ? n : { ...n, read_at: now })))
    const { error } = await supabase.rpc('mark_notifications_read', { p_scope: 'app', p_ids: ids })
    if (error) load().catch(() => {})
  }, [rows, load])
  return { rows, unread, failed, load, markRead }
}

/** Distance routière approximative (vol d'oiseau × 1,2), comme sur le site. */
export function roadKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.2
}
/** Avancement et arrivée estimés, avec les mêmes règles que le suivi du bureau (65 km/h si la vitesse est trop faible). */
export function progress(m: Mission, here: Here | null) {
  const o = m.origin_lat != null && m.origin_lng != null ? { lat: m.origin_lat, lng: m.origin_lng } : null, d = m.dest_lat != null && m.dest_lng != null ? { lat: m.dest_lat, lng: m.dest_lng } : null
  const total = o && d ? roadKm(o, d) : null
  if (!o || !d || !here) return { total, left: total, k: 0, minutes: null }
  const done = roadKm(o, here), left = roadKm(here, d)
  return { total, left, k: done + left > 0 ? done / (done + left) : 0, minutes: Math.round((left / ((here.speed ?? 0) > 20 ? here.speed! : 65)) * 60) }
}
