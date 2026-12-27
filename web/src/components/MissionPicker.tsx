import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { fetchAll } from '../lib/data'
import { day, money } from '../lib/i18n'
import { qtyText } from '../lib/entities'
import type { Mission } from '../lib/types'

type Link = { mission_id: string; invoice_id: string; invoices: { number: string; status: string; kind?: string } | null }

/** Missions à détailler sur la facture : celles de l'ordre ou du client choisi, pas encore facturées. */
export default function MissionPicker({ invoiceId, clientId, orderId, value, onLoad, onChange }: {
  invoiceId?: string; clientId?: string | null; orderId?: string | null; value?: string[]; onLoad: (ids: string[]) => void; onChange: (ids: string[], sum: number) => void
}) {
  const { t } = useTranslation()
  const [all, setAll] = useState<Mission[] | null>(null), [taken, setTaken] = useState<Set<string>>(new Set())
  useEffect(() => {
    let on = true
    ;(async () => {
      const [ms, links] = await Promise.all([
        fetchAll<Mission>((a, b) => supabase.from('missions').select('id, ref, origin, destination, cargo, quantity, quantity_value, quantity_unit, price, planned_at, client_id, order_id, status').neq('status', 'cancelled').order('planned_at', { ascending: false }).order('id').range(a, b)),
        fetchAll<Link>((a, b) => supabase.from('invoice_missions').select('mission_id, invoice_id, invoices(number, status, kind)').order('mission_id').order('invoice_id').range(a, b)),
      ])
      if (!on) return
      setTaken(new Set(links.filter((l) => l.invoice_id !== invoiceId && l.invoices?.status !== 'cancelled' && (l.invoices?.kind ?? 'invoice') === 'invoice').map((l) => l.mission_id)))
      setAll(ms)
      if (!value) onLoad(links.filter((l) => l.invoice_id === invoiceId).map((l) => l.mission_id))
    })().catch(() => { if (on) setAll([]) })
    return () => { on = false }
  }, [invoiceId]) // eslint-disable-line react-hooks/exhaustive-deps
  const picked = new Set(value ?? [])
  const fits = (m: Mission) => (orderId ? m.order_id === orderId : !!clientId && m.client_id === clientId)
  const list = (all ?? []).filter((m) => fits(m) && (!taken.has(m.id) || picked.has(m.id)))
  const emit = (ids: Set<string>) => { const l = (all ?? []).filter((m) => ids.has(m.id)); onChange(l.map((m) => m.id), Math.round(l.reduce((s, m) => s + Number(m.price), 0) * 100) / 100) }
  // Client ou ordre changé : les missions d'un autre client ne restent pas cochées
  useEffect(() => {
    if (!all || !value?.length) return
    const keep = all.filter((m) => picked.has(m.id) && fits(m)).map((m) => m.id)
    if (keep.length !== value.length) emit(new Set(keep))
  }, [clientId, orderId, all]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!all) return <p className="note">{t('common.loading')}</p>
  if (!clientId && !orderId) return <p className="note">{t('inv.pickClient')}</p>
  if (!list.length) return <p className="note">{t('inv.noMissions')}</p>
  const toggle = (id: string) => { const n = new Set(picked); if (!n.delete(id)) n.add(id); emit(n) }
  const full = list.every((m) => picked.has(m.id))
  return (
    <div className="mpk">
      {list.length > 1 && <label className="all"><input type="checkbox" checked={full} onChange={() => emit(full ? new Set() : new Set(list.map((m) => m.id)))} />{t('inv.allMissions', { n: list.length })}</label>}
      <div className="mpl">
        {list.map((m) => (
          <label key={m.id} className={picked.has(m.id) ? 'on' : ''}>
            <input type="checkbox" checked={picked.has(m.id)} onChange={() => toggle(m.id)} />
            <span><b dir="ltr">{m.ref}</b> · <bdi>{m.origin}</bdi> – <bdi>{m.destination}</bdi><small>{[day(m.planned_at), m.cargo, qtyText(m, t)].filter(Boolean).join(' · ')}</small></span>
            <b className="num">{money(m.price)}</b>
          </label>
        ))}
      </div>
    </div>
  )
}
