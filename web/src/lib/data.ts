import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

/** Charge une table de la société de l'utilisateur (la RLS filtre côté serveur). */
export function useTable<T>(table: string, select = '*', order = 'created_at') {
  const [rows, setRows] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    const { data, error } = await supabase.from(table).select(select).order(order, { ascending: false })
    if (error) setError(error.message)
    else setRows((data ?? []) as T[])
    setLoading(false)
  }, [table, select, order])
  useEffect(() => { reload() }, [reload])
  return { rows, loading, error, reload, setRows }
}
