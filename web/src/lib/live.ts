import type { Driver, Mission, Position, Vehicle } from './types'
import { isFresh } from './useLivePositions'
import { roadKm } from './settings'

export type LiveState = 'live' | 'paused' | 'lost' | 'none'
export interface LiveRow {
  v: Vehicle; p?: Position; m?: Mission; d?: Driver; state: LiveState
  /** Part du trajet parcourue (0 à 1), d'après les distances estimées. */
  progress: number | null
  /** Temps restant estimé en minutes, seulement pendant un trajet suivi en direct. */
  eta: number | null
}
const CRUISE = 65 // km/h, utilisé quand la vitesse du moment est trop faible pour estimer l'arrivée

/** Véhicules avec leur mission et leur position ; ceux en mission d'abord. L'ordre donne le numéro affiché (carte et liste). */
export function liveRows(vehicles: Vehicle[], missions: Mission[], drivers: Driver[], positions: Record<string, Position>): LiveRow[] {
  return vehicles.map((v): LiveRow => {
    const p = positions[v.id]
    const m = missions.find((x) => (x.vehicle_id === v.id || (!x.vehicle_id && p?.mission_id === x.id)) && (x.status === 'en_route' || x.status === 'paused'))
    const d = drivers.find((x) => x.id === (m?.driver_id ?? p?.driver_id))
    const fresh = isFresh(p)
    const state: LiveState = m?.status === 'paused' ? 'paused' : fresh ? 'live' : p || m ? 'lost' : 'none'
    let progress: number | null = null, eta: number | null = null
    if (m && p && m.origin_lat != null && m.origin_lng != null && m.dest_lat != null && m.dest_lng != null) {
      const done = roadKm({ lat: m.origin_lat, lng: m.origin_lng }, p), left = roadKm(p, { lat: m.dest_lat, lng: m.dest_lng })
      progress = done + left > 0 ? done / (done + left) : 0
      if (fresh && m.status === 'en_route') eta = Math.round((left / ((p.speed_kmh ?? 0) > 20 ? p.speed_kmh! : CRUISE)) * 60)
    }
    return { v, p, m, d, state, progress, eta }
  }).sort((a, b) => Number(!!b.m) - Number(!!a.m))
}
export const duration = (min: number) => (min < 60 ? `${Math.round(min)} min` : `${Math.floor(min / 60)} h ${String(Math.round(min) % 60).padStart(2, '0')}`)
