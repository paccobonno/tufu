import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Position } from './types'

/**
 * Positions en direct : charge la dernière position de chaque véhicule,
 * puis écoute les mises à jour Supabase Realtime sur la table vehicle_positions.
 */
export function useLivePositions() {
  const [positions, setPositions] = useState<Record<string, Position>>({})
  const [, setNow] = useState(Date.now())

  useEffect(() => {
    let alive = true
    supabase.from('vehicle_positions').select('*').then(({ data }) => {
      if (!alive || !data) return
      setPositions(Object.fromEntries((data as Position[]).map((p) => [p.vehicle_id, p])))
    })
    const channel = supabase
      .channel('live-positions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vehicle_positions' }, (payload) => {
        const p = payload.new as Position
        if (p?.vehicle_id) setPositions((prev) => ({ ...prev, [p.vehicle_id]: p }))
      })
      .subscribe()
    // rafraîchit les « il y a X s » toutes les 5 secondes
    const timer = setInterval(() => setNow(Date.now()), 5000)
    return () => { alive = false; supabase.removeChannel(channel); clearInterval(timer) }
  }, [])

  return positions
}

/** Une position est « en direct » si elle a moins de 2 minutes. */
export const isFresh = (p?: Position) => !!p && Date.now() - new Date(p.recorded_at).getTime() < 120_000
export const ageSeconds = (p: Position) => Math.max(0, Math.round((Date.now() - new Date(p.recorded_at).getTime()) / 1000))
