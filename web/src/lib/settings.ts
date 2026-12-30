import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

export interface Settings {
  company_id: string
  legal_name: string | null; legal_form: string | null; activity: string; ice: string | null; rc: string | null
  if_number: string | null; patente: string | null; cnss: string | null; address: string | null; city: string | null
  phone: string | null; email: string | null
  vat_transport: number; vat_other: number; invoice_prefix: string; invoice_next: number; quote_prefix: string
  payment_terms_days: number; late_fee_pct: number; bank_name: string | null; rib: string | null; invoice_footer: string | null
  rate_truck: number; rate_van: number; rate_minibus: number; rate_bus: number; min_price: number
  waiting_per_hour: number; night_pct: number; weekend_pct: number
  fuel_price: number; overconsumption_pct: number; adblue_price: number; toll_per_100km: number
  driver_allowance_day: number; maintenance_per_km: number; tyres_per_km: number
  addon_market: boolean; addon_optim: boolean; addon_payments: boolean
  logo_path?: string | null; stamp_path?: string | null; signature_path?: string | null; manager_name?: string | null; operator_can_sign?: boolean
  /** Interrupteur général de la plateforme (paiement par carte autorisé), lu dans platform_settings. */
  platform_card?: boolean
  reminder_before_days: number; reminder_on_due: boolean; reminder_after_days: number[]
  alert_days: number; norm_truck: number; norm_van: number; norm_minibus: number; norm_bus: number
}

/** Paramètres de la société (une ligne par société, lue par le propriétaire et les opérateurs). */
export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const reload = useCallback(async () => {
    const [{ data }, { data: p }] = await Promise.all([
      supabase.from('company_settings').select('*').maybeSingle(),
      supabase.from('platform_settings').select('card_payments').maybeSingle(),
    ])
    setSettings(data ? { ...(data as Settings), platform_card: !!p?.card_payments } : null)
  }, [])
  useEffect(() => { reload() }, [reload])
  return { settings, reload, setSettings }
}

export const rateFor = (s: Settings, kind: string) =>
  Number((s as unknown as Record<string, number>)[`rate_${kind}`] ?? s.rate_truck)
export const normFor = (s: Settings, kind: string) =>
  Number((s as unknown as Record<string, number>)[`norm_${kind}`] ?? s.norm_truck)

/** Prix conseillé et coût estimé d'une mission, à partir des paramètres. */
export function estimateTrip(s: Settings, km: number, kind: string) {
  const days = Math.max(1, Math.ceil(km / 600))
  const price = Math.max(Number(s.min_price), Math.round((km * rateFor(s, kind)) / 10) * 10)
  const cost = (km * normFor(s, kind) / 100) * Number(s.fuel_price)
    + (km / 100) * Number(s.toll_per_100km)
    + km * (Number(s.maintenance_per_km) + Number(s.tyres_per_km))
    + days * Number(s.driver_allowance_day)
  return { km, price, cost, margin: price > 0 ? Math.round(((price - cost) / price) * 100) : 0 }
}

/** Distance routière approximative (vol d'oiseau × 1,2). */
export function roadKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180, dl = (b.lat - a.lat) * r, dg = (b.lng - a.lng) * r
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dg / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.2
}

/** Numéro de facture proposé ; il n'est consommé qu'à l'enregistrement (déclencheur en base, 0019). */
export const nextInvoiceNumber = (s: Settings) => `${s.invoice_prefix}${String(s.invoice_next).padStart(4, '0')}`
/** Facture vierge pré-remplie avec les paramètres : numéro, TVA, échéance. */
export function invoiceDraft(s: Settings | null) {
  const due = new Date(); due.setDate(due.getDate() + (s?.payment_terms_days ?? 30))
  return { number: s ? nextInvoiceNumber(s) : '', status: 'draft', vat_rate: s?.vat_transport ?? 10, due_at: due.toISOString().slice(0, 10) }
}
