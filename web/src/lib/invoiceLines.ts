import type { TFunction } from 'i18next'
import { supabase } from './supabase'

/** Lignes d'une facture : les mêmes à l'écran et dans le PDF. */
export interface Line { code: string; label: string; details: string[]; qty: number; unit: number; vat: number; total: number }
export interface LineMission { id?: string; ref: string; origin: string; destination: string; cargo: string | null; quantity: string | null; price: number; planned_at: string }
export interface FullInvoice {
  id: string; number: string; kind?: string; status: string; issued_at: string; due_at: string | null; order_id: string | null; payment_method: string | null
  amount_ht: number; amount_ttc: number | null; vat_rate: number | null
  clients: { name: string; ice: string | null; address: string | null; city: string | null; email: string | null; phone: string | null } | null
  client_orders: { reference: string; label: string | null } | null
}
const cent = (n: number) => Math.round(n * 100) / 100

/**
 * Une ligne par mission (1 trajet × prix HT). Le total des lignes est toujours le montant HT de la facture :
 * si le propriétaire l'a modifié, l'écart apparaît comme remise ou complément.
 * Sans mission choisie, une seule ligne de transport, avec les trajets de l'ordre rappelés dessous.
 */
export function invoiceLines(inv: Pick<FullInvoice, 'amount_ht' | 'client_orders'>, vat: number, linked: LineMission[], ofOrder: LineMission[], t: TFunction, date: (s: string) => string): Line[] {
  const ht = Number(inv.amount_ht), trip = (m: LineMission) => `${m.origin} - ${m.destination}`
  const by = (a: LineMission, b: LineMission) => a.planned_at.localeCompare(b.planned_at) || a.ref.localeCompare(b.ref)
  if (!linked.length) {
    const o = inv.client_orders
    return [{ code: o?.reference ?? '', label: [t('pdf.transport'), o?.label].filter(Boolean).join(' - '), details: [...ofOrder].sort(by).map((m) => `${m.ref} : ${trip(m)}, ${date(m.planned_at)}`), qty: 1, unit: ht, vat, total: ht }]
  }
  const lines = [...linked].sort(by).map((m): Line => ({
    code: m.ref, label: `${t('inv.trip')} ${trip(m)}`, details: [[date(m.planned_at), m.cargo, m.quantity].filter(Boolean).join(' · ')], qty: 1, unit: Number(m.price), vat, total: Number(m.price),
  }))
  const gap = cent(ht - lines.reduce((s, l) => s + l.total, 0))
  if (gap) lines.push({ code: '', label: t(gap < 0 ? 'inv.discount' : 'inv.extra'), details: [], qty: 1, unit: gap, vat, total: gap })
  return lines
}

const COLS = 'ref, origin, destination, cargo, quantity, price, planned_at'
/** Facture complète : client, missions choisies, missions de l'ordre et totaux. */
export async function loadInvoice(id: string, vatDefault: number) {
  const [{ data, error }, links] = await Promise.all([
    supabase.from('invoices').select('*, clients(name, ice, address, city, email, phone), client_orders(reference, label)').eq('id', id).single(),
    supabase.from('invoice_missions').select(`missions(${COLS})`).eq('invoice_id', id),
  ])
  if (error || !data) throw error ?? new Error('not found')
  if (links.error) throw links.error
  const inv = data as unknown as FullInvoice
  const linked = (links.data ?? []).map((l) => (l as unknown as { missions: LineMission | null }).missions).filter((m): m is LineMission => !!m)
  let ofOrder: LineMission[] = []
  if (!linked.length && inv.order_id) ofOrder = ((await supabase.from('missions').select(COLS).eq('order_id', inv.order_id).neq('status', 'cancelled')).data ?? []) as LineMission[]
  const ht = Number(inv.amount_ht), rate = inv.vat_rate != null && Number.isFinite(Number(inv.vat_rate)) ? Number(inv.vat_rate) : vatDefault
  const ttc = inv.amount_ttc != null && Number.isFinite(Number(inv.amount_ttc)) ? Number(inv.amount_ttc) : cent(ht * (1 + rate / 100))
  return { inv, linked, ofOrder, ht, rate, ttc, vat: cent(ttc - ht) }
}
