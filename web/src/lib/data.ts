import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

const BY_NAME = ['name', 'full_name', 'plate', 'reference']
const PAGE = 1000, MAX_ROWS = 50_000
const KEY: Record<string, string> = { vehicle_positions: 'vehicle_id' }

/** Lit toutes les lignes d'une requête, par pages de 1 000 (limite de Supabase par requête). */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const all: T[] = []
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw error
    all.push(...((data ?? []) as T[]))
    if (((data ?? []) as T[]).length < PAGE) break
  }
  return all
}

/** Charge une table de la société de l'utilisateur (la RLS filtre côté serveur). */
export function useTable<T>(table: string, select = '*', order = 'created_at') {
  const [rows, setRows] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    // Noms, plaques et références de A à Z ; dates du plus récent au plus ancien. Par pages : Supabase limite à 1 000 lignes par requête.
    const ascending = BY_NAME.includes(order)
    const all: T[] = []
    let failed: string | null = null
    for (let from = 0; from < MAX_ROWS; from += PAGE) {
      const { data, error } = await supabase.from(table).select(select).order(order, { ascending }).order(KEY[table] ?? 'id').range(from, from + PAGE - 1)
      if (error) { failed = error.message; break }
      all.push(...((data ?? []) as T[]))
      if ((data ?? []).length < PAGE) break
    }
    setError(failed)
    if (!failed) setRows(all)
    setLoading(false)
  }, [table, select, order])
  useEffect(() => { reload() }, [reload])
  return { rows, loading, error, reload, setRows }
}
