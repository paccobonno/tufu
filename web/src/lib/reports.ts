import { fuelStats } from './fuel'
import { roadKm, type Settings } from './settings'
import type { ClientOrder, Driver, FuelVoucher, Invoice, Mission, Vehicle } from './types'
import type { Bill, Fee } from './bills'

/** Calculs de la page Rapports, sans affichage : période, comparaison, filtres, puis un résultat par module. */
export interface SubOrder { id: string; ref: string; subcontractor_id: string | null; origin: string; destination: string; amount: number; status: 'to_pay' | 'paid'; created_at: string }
export interface Data {
  missions: (Mission & { created_at?: string })[]; fuel: FuelVoucher[]; invoices: Invoice[]; orders: SubOrder[]; clientOrders: ClientOrder[]
  vehicles: Vehicle[]; drivers: Driver[]; clients: { id: string; name: string }[]; subs: { id: string; name: string }[]; fees: Fee[]; bills: Bill[]; settings: Settings | null
}
export interface Filters { client?: string; vehicle?: string; driver?: string }
/** [from, to[ en heure locale. */
export interface Range { from: Date; to: Date }

const D = 864e5
export const PRESETS = ['today', 'd7', 'd30', 'd90', 'month', 'lastMonth', 'quarter', 'year', 'm12', 'custom'] as const
export type Preset = (typeof PRESETS)[number]
export const COMPARE = ['prev', 'year', 'none'] as const
export type Compare = (typeof COMPARE)[number]

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const plus = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)
/** Même jour, n mois plus loin (31 mars − 1 mois = fin février). */
const shift = (d: Date, months: number) => { const last = new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate(); return new Date(d.getFullYear(), d.getMonth() + months, Math.min(d.getDate(), last)) }
/** Une date seule (« 2026-12-25 ») est un jour local, pas minuit UTC. */
export const at = (s: string | null | undefined) => (s ? (s.length === 10 ? new Date(`${s}T00:00:00`) : new Date(s)).getTime() : NaN)
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function rangeOf(p: Preset, custom?: { from: string; to: string }, now = new Date()): Range {
  const today = midnight(now), end = plus(today, 1)
  switch (p) {
    case 'today': return { from: today, to: end }
    case 'd7': return { from: plus(end, -7), to: end }
    case 'd90': return { from: plus(end, -90), to: end }
    case 'month': return { from: new Date(today.getFullYear(), today.getMonth(), 1), to: end }
    case 'lastMonth': return { from: new Date(today.getFullYear(), today.getMonth() - 1, 1), to: new Date(today.getFullYear(), today.getMonth(), 1) }
    case 'quarter': return { from: new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1), to: end }
    case 'year': return { from: new Date(today.getFullYear(), 0, 1), to: end }
    case 'm12': return { from: shift(end, -12), to: end }
    case 'custom': {
      const a = new Date(at(custom?.from)), b = new Date(at(custom?.to))
      if (!isNaN(+a) && !isNaN(+b)) return a <= b ? { from: a, to: plus(b, 1) } : { from: b, to: plus(a, 1) }
    }
  }
  return { from: plus(end, -30), to: end }
}
const CAL: Partial<Record<Preset, number>> = { month: 1, lastMonth: 1, quarter: 3, year: 12, m12: 12 }
/** Période de comparaison : même durée juste avant (même avancement pour un mois, un trimestre ou une année), ou il y a un an. */
export function compareRange(r: Range, p: Preset, c: Compare): Range | null {
  if (c === 'none') return null
  const back = (n: number) => ({ from: shift(r.from, -n), to: p === 'lastMonth' ? new Date(r.to.getFullYear(), r.to.getMonth() - n, 1) : plus(shift(plus(r.to, -1), -n), 1) })
  if (c === 'year') return back(12)
  if (CAL[p]) return back(CAL[p]!)
  const days = Math.round((+r.to - +r.from) / D)
  return { from: plus(r.from, -days), to: r.from }
}

/** Premier jour d'activité connu (mission ou plein), pour ne pas comparer à une période d'avant l'arrivée des données. */
export const firstDay = (d: Data) => { let m = Infinity; for (const x of d.missions) if (x.status !== 'planned') m = Math.min(m, doneAt(x)); for (const x of d.fuel) m = Math.min(m, at(x.filled_at)); return m }
/** La période de comparaison est-elle couverte par les données ? Tolérance : un dixième de sa durée. */
export const covered = (first: number, r: Range) => first <= +r.from + (+r.to - +r.from) / 10

export interface Bucket extends Range { unit: 'day' | 'week' | 'month' }
export function buckets(r: Range): Bucket[] {
  const days = Math.round((+r.to - +r.from) / D), unit = days <= 31 ? 'day' : days <= 182 ? 'week' : 'month'
  const out: Bucket[] = []
  for (let a = r.from; a < r.to;) {
    const next = unit === 'day' ? plus(a, 1) : unit === 'week' ? plus(a, 7 - ((a.getDay() + 6) % 7)) : new Date(a.getFullYear(), a.getMonth() + 1, 1)
    const b = next < r.to ? next : r.to
    out.push({ from: a, to: b, unit }); a = b
  }
  // Un an et plus d'historique : au-delà de 24 mois, par trimestre
  if (unit === 'month' && out.length > 24) { const q: Bucket[] = []; for (let i = 0; i < out.length; i += 3) q.push({ from: out[i].from, to: out[Math.min(i + 2, out.length - 1)].to, unit }); return q }
  return out
}

const within = (x: number, r: Range) => x >= +r.from && x < +r.to
const sum = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const group = <T,>(l: T[], key: (x: T) => string | null | undefined) => { const m = new Map<string, T[]>(); for (const x of l) { const k = key(x) ?? ''; const g = m.get(k); if (g) g.push(x); else m.set(k, [x]) } return m }
const doneAt = (m: Mission) => at(m.delivered_at ?? m.planned_at)
export const missionKm = (m: Mission) => (m.origin_lat != null && m.origin_lng != null && m.dest_lat != null && m.dest_lng != null ? roadKm({ lat: m.origin_lat, lng: m.origin_lng }, { lat: m.dest_lat, lng: m.dest_lng }) : 0)
/** Avoirs en négatif, brouillons, devis et annulées exclus. */
const billed = (i: Invoice) => i.status !== 'draft' && i.status !== 'cancelled' && i.kind !== 'quote'
const sign = (i: Invoice) => (i.kind === 'credit_note' ? -1 : 1)
const fuelCost = (f: FuelVoucher) => Number(f.liters) * Number(f.price_per_liter)

export interface Core {
  done: Mission[]; cancelled: Mission[]; fuel: FuelVoucher[]; invoices: Invoice[]; orders: SubOrder[]
  revenue: number; trips: number; km: number; kmRevenue: number; costs: { fuel: number; sub: number; estimated: number; tufu: number }; cost: number; margin: number
  /** Faux avec un filtre client ou chauffeur : le gasoil n'est pas rattaché à un client ni à un chauffeur. */
  costKnown: boolean
  started: number; onTime: number; hours: number | null
}

export function core(d: Data, r: Range, f: Filters): Core {
  const hit = (m: Mission) => (!f.client || m.client_id === f.client) && (!f.vehicle || m.vehicle_id === f.vehicle) && (!f.driver || m.driver_id === f.driver)
  const mine = d.missions.filter(hit)
  const done = mine.filter((m) => m.status === 'delivered' && within(doneAt(m), r))
  const cancelled = mine.filter((m) => m.status === 'cancelled' && within(at(m.planned_at), r))
  const costKnown = !f.client && !f.driver
  const fuel = d.fuel.filter((x) => (!f.vehicle || x.vehicle_id === f.vehicle) && within(at(x.filled_at), r))
  const invoices = d.invoices.filter((i) => billed(i) && (!f.client || i.client_id === f.client) && within(at(i.issued_at), r))
  // Un ordre de transport qui reprend une mission déjà sous-traitée n'est pas compté deux fois
  const key = (s: string | null, o: string, t: string, a: number) => `${s}|${o.trim().toLowerCase()}|${t.trim().toLowerCase()}|${a}`
  const known = new Set(d.missions.filter((m) => m.subcontractor_id && Number(m.subcontract_amount)).map((m) => key(m.subcontractor_id, m.origin, m.destination, Number(m.subcontract_amount))))
  const orders = f.client || f.vehicle || f.driver ? [] : d.orders.filter((o) => within(at(o.created_at), r) && !known.has(key(o.subcontractor_id, o.origin, o.destination, Number(o.amount))))
  const located = done.filter((m) => missionKm(m) > 0), own = done.filter((m) => !m.subcontractor_id)
  const costs = {
    fuel: costKnown ? sum(fuel, fuelCost) : 0,
    sub: sum(done, (m) => Number(m.subcontract_amount ?? 0)) + sum(orders, (o) => o.amount),
    estimated: costKnown ? sum(own, (m) => estimate(m, d.settings)) : 0,
    tufu: costKnown && !f.vehicle ? sum(d.bills.filter((b) => b.status !== 'void' && within(at(b.created_at), r)), (b) => b.amount) : 0,
  }
  const revenue = sum(done, (m) => m.price), cost = costs.fuel + costs.sub + costs.estimated + costs.tufu
  const begun = mine.filter((m) => m.started_at && m.status !== 'cancelled' && within(at(m.started_at), r))
  const times = done.map((m) => (at(m.delivered_at) - at(m.started_at)) / 36e5).filter((h) => h > 0)
  return {
    done, cancelled, fuel, invoices, orders, revenue, trips: done.length, km: sum(located, missionKm), kmRevenue: sum(located, (m) => m.price), costs, cost, margin: revenue - cost, costKnown,
    started: begun.length, onTime: begun.filter((m) => at(m.started_at) < +plus(new Date(at(m.planned_at)), 1)).length,
    hours: times.length ? sum(times, (h) => h) / times.length : null,
  }
}
/** Péages, entretien, pneus et indemnité chauffeur : tarifs des Paramètres × distance chargée estimée. Zéro si rien n'est saisi. */
export function estimate(m: Mission, s: Settings | null) {
  if (!s) return 0
  const km = missionKm(m), days = m.started_at && m.delivered_at ? Math.max(1, Math.ceil((at(m.delivered_at) - at(m.started_at)) / D)) : 1
  return km * (Number(s.toll_per_100km) / 100 + Number(s.maintenance_per_km) + Number(s.tyres_per_km)) + days * Number(s.driver_allowance_day)
}

const named = (l: { id: string; name: string }[]) => new Map(l.map((x) => [x.id, x.name]))
const by = <T,>(f: (x: T) => number) => (a: T, b: T) => f(b) - f(a)

export const trend = (d: Data, r: Range, f: Filters) => buckets(r).map((b) => { const c = core(d, b, f); return { b, revenue: c.revenue, cost: c.cost, margin: c.margin, trips: c.trips, liters: sum(c.fuel, (x) => x.liters), fuel: c.costs.fuel } })

export function clientRows(d: Data, c: Core) {
  const n = named(d.clients), open = group(d.invoices.filter((i) => billed(i) && i.status !== 'paid' && i.kind !== 'credit_note'), (i) => i.client_id)
  return [...group(c.done, (m) => m.client_id)].map(([id, l]) => { const revenue = sum(l, (m) => m.price); return { id, name: n.get(id) ?? '', trips: l.length, revenue, share: c.revenue ? revenue / c.revenue : 0, avg: revenue / l.length, unpaid: id ? sum(open.get(id) ?? [], (i) => i.amount_ttc) : 0 } }).sort(by((x) => x.revenue))
}
const clean = (s: string | null | undefined) => (s ?? '').trim()
export function routeRows(c: Core) {
  return [...group(c.done, (m) => `${clean(m.origin).toLowerCase()}|${clean(m.destination).toLowerCase()}`)].map(([, l]) => {
    const revenue = sum(l, (m) => m.price), loc = l.filter((m) => missionKm(m) > 0), km = sum(loc, missionKm)
    return { name: `${clean(l[0].origin)} → ${clean(l[0].destination)}`, trips: l.length, revenue, avg: revenue / l.length, perKm: km ? sum(loc, (m) => m.price) / km : null }
  }).sort(by((x) => x.revenue))
}
export const cargoRows = (c: Core) => [...group(c.done, (m) => clean(m.cargo).toLowerCase())].map(([k, l]) => ({ name: k ? clean(l[0].cargo) : '', trips: l.length, revenue: sum(l, (m) => m.price) })).sort(by((x) => x.revenue))

/** Jours distincts avec une mission en cours, sur les jours écoulés de la période. */
function busyDays(list: Mission[], r: Range, now: number) {
  const days = new Set<string>(), end = Math.min(+r.to, now)
  for (const m of list) {
    if (!m.started_at || m.status === 'cancelled') continue
    const stop = Math.min(at(m.delivered_at) || now, end - 1)
    for (let x = midnight(new Date(Math.max(at(m.started_at), +r.from))); +x <= stop; x = plus(x, 1)) days.add(isoDay(x))
  }
  return days.size
}
export function vehicleRows(d: Data, r: Range, c: Core, f: Filters, now = Date.now()) {
  const total = Math.max(1, Math.ceil((Math.min(+r.to, now) - +r.from) / D)), all = group(d.missions, (m) => m.vehicle_id), done = group(c.done, (m) => m.vehicle_id), fuel = group(c.fuel, (x) => x.vehicle_id)
  return d.vehicles.filter((v) => !f.vehicle || v.id === f.vehicle).map((v) => {
    const l = done.get(v.id) ?? [], revenue = sum(l, (m) => m.price), gas = sum(fuel.get(v.id) ?? [], fuelCost)
    const cost = gas + sum(l, (m) => Number(m.subcontract_amount ?? 0)) + sum(l.filter((m) => !m.subcontractor_id), (m) => estimate(m, d.settings))
    const s = fuelStats(fuel.get(v.id) ?? [], v, d.settings), busy = busyDays(all.get(v.id) ?? [], r, now)
    return { id: v.id, name: v.plate, model: v.model, status: v.status, trips: l.length, revenue, fuel: gas, cost, margin: revenue - cost, rate: revenue ? (revenue - cost) / revenue : null, km: sum(l, missionKm), cons: s.cons, over: s.over, excess: Math.max(0, s.excessL), busy, usage: Math.min(1, busy / total) }
  }).sort(by((x) => x.revenue))
}
export function driverRows(d: Data, r: Range, c: Core) {
  const done = group(c.done, (m) => m.driver_id), ko = group(c.cancelled, (m) => m.driver_id), n = new Map(d.drivers.map((x) => [x.id, x.full_name]))
  return [...new Set([...done.keys(), ...ko.keys()])].filter(Boolean).map((id) => {
    const l = done.get(id) ?? [], begun = l.filter((m) => m.started_at), h = l.map((m) => (at(m.delivered_at) - at(m.started_at)) / 36e5).filter((x) => x > 0)
    return { id, name: n.get(id) ?? '', trips: l.length, revenue: sum(l, (m) => m.price), km: sum(l, missionKm), onTime: begun.length ? begun.filter((m) => at(m.started_at) < +plus(new Date(at(m.planned_at)), 1)).length / begun.length : null, hours: h.length ? sum(h, (x) => x) / h.length : null, cancelled: (ko.get(id) ?? []).length }
  }).sort(by((x) => x.revenue))
}
export const stationRows = (c: Core) => [...group(c.fuel, (f) => clean(f.station).toLowerCase())].map(([k, l]) => { const liters = sum(l, (f) => f.liters), amount = sum(l, fuelCost); return { name: k ? clean(l[0].station) : '', count: l.length, liters, amount, ppl: liters ? amount / liters : 0 } }).sort(by((x) => x.amount))
export const fuelTotals = (c: Core) => { const liters = sum(c.fuel, (f) => f.liters), amount = sum(c.fuel, fuelCost); return { liters, amount, ppl: liters ? amount / liters : null } }

export function cash(d: Data, r: Range, f: Filters) {
  return buckets(r).map((b) => { const l = core(d, b, f).invoices, billedTtc = sum(l, (i) => sign(i) * Number(i.amount_ttc)), paid = sum(l.filter((i) => i.status === 'paid'), (i) => sign(i) * Number(i.amount_ttc)); return { b, count: l.length, billed: billedTtc, paid, open: billedTtc - paid } })
}
export const methodRows = (c: Core) => { const l = c.invoices.filter((i) => i.status === 'paid' && i.kind !== 'credit_note'), all = sum(l, (i) => i.amount_ttc); return [...group(l, (i) => i.payment_method)].map(([k, g]) => { const amount = sum(g, (i) => i.amount_ttc); return { key: k, count: g.length, amount, share: all ? amount / all : 0 } }).sort(by((x) => x.amount)) }

/** Ce que les clients doivent aujourd'hui, par ancienneté de l'échéance (indépendant de la période). */
export function ageing(d: Data, f: Filters, now = new Date()) {
  const today = +midnight(now), l = d.invoices.filter((i) => billed(i) && i.status !== 'paid' && i.kind !== 'credit_note' && (!f.client || i.client_id === f.client))
  const late = (i: Invoice) => (i.due_at ? Math.round((today - at(i.due_at)) / D) : 0)
  const rows = ([['due', -Infinity, 0], ['a30', 1, 30], ['a60', 31, 60], ['a90', 61, 90], ['over', 91, Infinity]] as const).map(([key, a, b]) => { const g = l.filter((i) => late(i) >= a && late(i) <= b); return { key, count: g.length, amount: sum(g, (i) => i.amount_ttc) } })
  return { rows, total: sum(rows, (x) => x.amount), late: sum(rows.slice(1), (x) => x.amount), lateCount: sum(rows.slice(1), (x) => x.count) }
}
/** Ordres clients : prix convenu moins ce qui est déjà facturé (HT). */
export function toInvoice(d: Data, f: Filters) {
  const inv = group(d.invoices.filter((i) => i.status !== 'cancelled' && i.kind !== 'quote'), (i) => i.order_id)
  return d.clientOrders.filter((o) => o.status !== 'cancelled' && (!f.client || o.client_id === f.client)).map((o) => ({ id: o.id, name: o.reference, client: d.clients.find((c) => c.id === o.client_id)?.name ?? '', price: Number(o.price), left: Math.round((Number(o.price) - sum(inv.get(o.id) ?? [], (i) => sign(i) * Number(i.amount_ht))) * 100) / 100 })).filter((o) => o.left > 0).sort(by((o) => o.left))
}
export function subRows(d: Data, c: Core) {
  const n = named(d.subs), m = c.done.filter((x) => x.subcontractor_id && Number(x.subcontract_amount)), trips = group(m, (x) => x.subcontractor_id), orders = group(c.orders, (o) => o.subcontractor_id)
  return [...new Set([...trips.keys(), ...orders.keys()])].map((id) => {
    const a = trips.get(id) ?? [], b = orders.get(id) ?? [], sold = sum(a, (x) => x.price), paidOut = sum(a, (x) => Number(x.subcontract_amount))
    return { id, name: n.get(id) ?? '', count: a.length + b.length, amount: paidOut + sum(b, (o) => o.amount), due: sum(b.filter((o) => o.status === 'to_pay'), (o) => o.amount), margin: a.length ? sold - paidOut : null }
  }).sort(by((x) => x.amount))
}
export const marketRows = (d: Data, r: Range) => [...group(d.fees.filter((x) => !x.waived_at && within(at(x.created_at), r)), (x) => x.counterpart)].map(([name, l]) => ({ name, count: l.length, value: sum(l, (x) => x.base), fee: sum(l, (x) => x.amount) })).sort(by((x) => x.value))

export const STATUSES = ['delivered', 'en_route', 'paused', 'planned', 'cancelled'] as const
export function operations(d: Data, r: Range, f: Filters, c: Core) {
  const l = d.missions.filter((m) => (!f.client || m.client_id === f.client) && (!f.vehicle || m.vehicle_id === f.vehicle) && (!f.driver || m.driver_id === f.driver))
  const st = STATUSES.map((s) => ({ key: s, count: s === 'delivered' ? c.trips : s === 'cancelled' ? c.cancelled.length : l.filter((m) => m.status === s && within(at(m.planned_at), r)).length }))
  const week = Array.from({ length: 7 }, (_, i) => { const g = c.done.filter((m) => (new Date(doneAt(m)).getDay() + 6) % 7 === i); return { day: i, count: g.length, revenue: sum(g, (m) => m.price) } })
  const why = [...group(c.cancelled, (m) => clean(m.cancel_reason).toLowerCase())].map(([k, g]) => ({ name: k ? clean(g[0].cancel_reason) : '', count: g.length, lost: sum(g, (m) => m.price) })).sort(by((x) => x.count))
  return { st, total: sum(st, (x) => x.count), week, why }
}
/** Papiers et permis expirés ou bientôt, à ce jour. */
export function expiries(d: Data, papers: readonly (readonly [string, string])[], now = new Date()) {
  const lim = d.settings?.alert_days ?? 30, today = +midnight(now), out: { name: string; what: string; date: string; days: number }[] = []
  const add = (name: string, what: string, date?: string | null) => { if (!date) return; const days = Math.round((at(date) - today) / D); if (days <= lim) out.push({ name, what, date, days }) }
  for (const v of d.vehicles) for (const [k, label] of papers) add(v.plate, label, (v as unknown as Record<string, string | null>)[k])
  for (const x of d.drivers) for (const [k, l] of [['license_until', 'f.licenseUntil'], ['cin_until', 'f.cinUntil'], ['medical_until', 'f.medicalUntil'], ['pro_card_until', 'f.proCardUntil']] as const) add(x.full_name, l, x[k] ?? null)
  return out.sort((a, b) => a.days - b.days)
}

export interface Insight { tone: 'good' | 'warn' | 'bad'; icon: string; key: string; to: string; money?: number; pct?: number; n?: number; name?: string }
/** Points d'attention : chaque phrase reprend un chiffre calculé, aucun conseil générique. */
export function insights(d: Data, r: Range, f: Filters, c: Core, p: Core | null): Insight[] {
  const out: Insight[] = [], days = (+r.to - +r.from) / D
  if (p && p.revenue > 0) { const x = c.revenue / p.revenue - 1; if (x <= -0.15) out.push({ tone: 'bad', icon: 'reports', key: 'down', pct: -x, money: p.revenue - c.revenue, to: '/missions' }); else if (x >= 0.15) out.push({ tone: 'good', icon: 'reports', key: 'up', pct: x, money: c.revenue - p.revenue, to: '/missions' }) }
  if (c.costKnown && c.revenue > 0 && c.margin < 0) out.push({ tone: 'bad', icon: 'coins', key: 'loss', money: -c.margin, to: '/reports' })
  const a = ageing(d, f); if (a.late > 0) out.push({ tone: 'bad', icon: 'billing', key: 'late', money: a.late, n: a.lateCount, to: '/billing' })
  if (!f.client && !f.driver && !f.vehicle) {
    const left = toInvoice(d, f); if (left.length) out.push({ tone: 'warn', icon: 'orders', key: 'uninvoiced', money: sum(left, (x) => x.left), n: left.length, to: '/orders' })
    const top = clientRows(d, c)[0]; if (top?.name && c.trips >= 5 && top.share >= 0.4) out.push({ tone: 'warn', icon: 'clients', key: 'dependent', name: top.name, pct: top.share, to: `/clients/${top.id}` })
  }
  if (c.costKnown) for (const v of vehicleRows(d, r, c, f)) {
    if (v.trips && v.margin < 0) out.push({ tone: 'bad', icon: 'fleet', key: 'vehicleLoss', name: v.name, money: -v.margin, to: `/fleet/${v.id}` })
    if (v.over != null && v.over > Number(d.settings?.overconsumption_pct ?? 12)) out.push({ tone: 'warn', icon: 'fuel', key: 'over', name: v.name, pct: v.over / 100, n: Math.round(v.excess), to: `/fleet/${v.id}` })
    if (days >= 7 && !v.busy && v.status !== 'maintenance') out.push({ tone: 'warn', icon: 'fleet', key: 'idle', name: v.name, to: `/fleet/${v.id}` })
  }
  const n = c.trips + c.cancelled.length; if (c.cancelled.length >= 2 && c.cancelled.length / n >= 0.1) out.push({ tone: 'warn', icon: 'ban', key: 'cancelled', pct: c.cancelled.length / n, n: c.cancelled.length, to: '/missions' })
  if (c.started >= 5 && c.onTime / c.started < 0.85) out.push({ tone: 'warn', icon: 'clock', key: 'lateStart', pct: 1 - c.onTime / c.started, n: c.started - c.onTime, to: '/missions' })
  const x = fuelTotals(c).ppl, y = p && fuelTotals(p).ppl; if (x && y && x / y - 1 >= 0.03) out.push({ tone: 'warn', icon: 'fuel', key: 'fuelPrice', pct: x / y - 1, to: '/fuel' })
  const rank = { bad: 0, warn: 1, good: 2 }
  return out.sort((q, w) => rank[q.tone] - rank[w.tone]).slice(0, 9)
}
