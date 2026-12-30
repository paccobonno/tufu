import i18n, { locale } from './i18n'
import { supabase } from './supabase'
import type { StatusFilter } from './paged'

/** Factures TUFU → société : abonnement, changement d'offre et commissions de la bourse. */
export interface BillLine { kind: 'plan_change' | 'credit' | 'commission' | 'waived'; from?: string; to?: string; label?: string; base?: number; pct?: number; amount: number }
export interface Bill { id: string; company_id: string; number: string; kind?: 'subscription' | 'plan_change' | 'commission'; plan_id: string; period_start: string; period_end: string; amount: number; currency: string; status: 'open' | 'paid' | 'failed' | 'void'; due_at: string; paid_at?: string | null; created_at: string; lines?: BillLine[] }
export interface Fee { id: string; company_id: string; side: 'publisher' | 'responder'; counterpart: string; origin: string; destination: string; base: number; pct: number; amount: number; currency: string; invoice_id: string | null; waived_at: string | null; waive_reason: string | null; created_at: string }
export interface Payment { id: string; company_id: string; purpose: string; platform_invoice_id: string | null; provider: 'cmi' | 'stripe' | Manual; amount: number; currency: string; status: 'pending' | 'paid' | 'failed' | 'refunded'; provider_ref: string | null; card_brand?: string | null; card_last4?: string | null; paid_on?: string | null; note?: string | null; created_at: string }
export interface Card { id: string; brand: string; last4: string; exp_month: number; exp_year: number; is_default: boolean; status: 'active' | 'failed' }
export interface NextBill { date: string; currency: string; subscription: number; fees: number; count: number; credit: number; total: number }
export interface Bank { bank?: string; holder?: string; rib?: string; iban?: string; swift?: string }
export const BANK_FIELDS = ['holder', 'bank', 'rib', 'iban', 'swift'] as const
export const MANUAL = ['transfer', 'cheque', 'cash'] as const
export type Manual = (typeof MANUAL)[number]
export type Method = 'card' | Manual

/** Montant exact : les centimes d'une commission s'affichent s'il y en a. */
export const cash = (n: number, cur: string) => `${new Intl.NumberFormat(locale(), { minimumFractionDigits: Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 }).format(n)} ${cur}`

const sum = (l: BillLine[] | undefined, k: BillLine['kind'][]) => (l ?? []).filter((x) => k.includes(x.kind)).reduce((s, x) => s + Number(x.amount), 0)
/** Part de la bourse, avoir déduit, et abonnement (le reste). */
export function billParts(b: Bill) {
  const fees = sum(b.lines, ['commission', 'waived']), credit = sum(b.lines, ['credit'])
  return { fees, credit, plan: Math.round((Number(b.amount) - fees - credit) * 100) / 100 }
}
export const unpaid = (b: Bill) => b.status === 'open' || b.status === 'failed'
export const late = (b: Bill) => unpaid(b) && b.due_at < new Date().toISOString().slice(0, 10)
export const billTone = (b: Bill) => (b.status === 'paid' ? 'ok' : b.status === 'void' ? 'delivered' : late(b) || b.status === 'failed' ? 'bad' : 'warn')
export const billState = (b: Bill) => (late(b) ? 'bill.late' : b.status === 'open' ? 'bill.toPay' : b.status === 'void' ? 'bill.void' : `pay.${b.status}`)
export const feeState = (f: Fee, b?: Bill): [string, string] => (f.waived_at ? ['delivered', 'bill.fee.waived'] : !f.invoice_id ? ['planned', 'bill.fee.next'] : b?.status === 'paid' ? ['ok', 'pay.paid'] : ['warn', 'bill.toPay'])
type T = (k: string) => string
/** Filtres par statut des factures, commissions et paiements (mêmes libellés que les pastilles). */
export const billFilter = (t: T): StatusFilter<Bill> => ({ of: billState, keys: ['bill.toPay', 'bill.late', 'pay.paid', 'pay.failed', 'bill.void'], label: t })
export const feeFilter = (t: T, bill: (f: Fee) => Bill | undefined): StatusFilter<Fee> => ({ of: (f) => feeState(f, bill(f))[1], keys: ['bill.fee.next', 'bill.toPay', 'pay.paid', 'bill.fee.waived'], label: t })
export const payFilter = (t: T): StatusFilter<Payment> => ({ of: (p) => p.status, keys: ['pending', 'paid', 'failed', 'refunded'], label: (k) => t(`pay.${k}`) })
export const isManual = (p: string): p is Manual => (MANUAL as readonly string[]).includes(p)
export const methodName = (p: Payment) => (isManual(p.provider) ? i18n.t(`pm.${p.provider}`) : i18n.t('bill.card'))
export const cardName = (brand?: string | null, last4?: string | null) => (last4 ? `${brand ? brand[0].toUpperCase() + brand.slice(1).toLowerCase() : ''} •••• ${last4}`.trim() : '')
export const cardState = (c: Card): [string, string] => {
  const end = new Date(c.exp_year, c.exp_month, 1).getTime(), now = Date.now()
  return end <= now ? ['bad', 'bill.cardExpired'] : c.status === 'failed' ? ['bad', 'bill.cardFailed'] : end - now < 60 * 864e5 ? ['warn', 'bill.cardSoon'] : ['ok', 'bill.cardOk']
}
/** Coordonnées bancaires de TUFU, ou null si le portail ne les a pas encore. */
export async function tufuBank(): Promise<Bank | null> {
  const { data } = await supabase.from('platform_settings').select('bank').maybeSingle()
  const b = (data?.bank ?? {}) as Bank
  return b.rib || b.iban ? b : null
}
