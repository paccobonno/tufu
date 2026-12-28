import type { ReactNode } from 'react'
import type { TFunction } from 'i18next'
import { Columns, HBars } from '../components/ReportCharts'
import { cash as cashText } from './bills'
import { PAPERS } from './entities'
import { dateLocale, day, locale } from './i18n'
import * as R from './reports'

export type Kind = 'text' | 'money' | 'int' | 'pct' | 'dec' | 'date'
export type Cell = string | number | null
export interface Column { label: string; kind: Kind }
export interface Ctx { d: R.Data; r: R.Range; f: R.Filters; c: R.Core; t: TFunction; cur: string }
export interface Result { columns: Column[]; rows: Cell[][]; links?: (string | null)[]; chart?: ReactNode; note?: string; empty?: string; total?: Cell[] }
export const GROUPS = ['finance', 'sales', 'fleet', 'operations'] as const
export type Group = (typeof GROUPS)[number]
/** `by` : filtres que le module sait appliquer ; `now` : situation du jour, indépendante de la période. */
export interface Module { id: string; group: Group; wide?: boolean; icon: string; by: (keyof R.Filters)[]; now?: boolean; build: (x: Ctx) => Result }

const num = (n: number, d = 0) => new Intl.NumberFormat(locale(), { maximumFractionDigits: d }).format(n)
const short = (n: number) => new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n)
export const fmt = (v: Cell, k: Kind, cur: string): string => (v == null || v === '' ? '—' : k === 'money' ? cashText(Math.round(Number(v)), cur) : k === 'int' ? num(Number(v)) : k === 'dec' ? num(Number(v), 1) : k === 'pct' ? `${num(Number(v) * 100)} %` : k === 'date' ? day(String(v)) : String(v))
const label = (b: R.Bucket, full: boolean) => b.unit === 'month' ? b.from.toLocaleDateString(dateLocale(), full ? { month: 'long', year: 'numeric' } : { month: 'short' })
  : b.unit === 'week' && full ? `${b.from.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })} – ${new Date(+b.to - 1).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })}`
    : b.from.toLocaleDateString(dateLocale(), full ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' })
const col = (label: string, kind: Kind = 'text'): Column => ({ label, kind })
const ALL: (keyof R.Filters)[] = ['client', 'vehicle', 'driver']
const TOP = 6

export const MODULES: Module[] = [
  { id: 'trend', group: 'finance', wide: true, icon: 'reports', by: ALL, build: ({ d, r, f, c, t, cur }) => {
    const l = R.trend(d, r, f), m = (n: number) => fmt(n, 'money', cur), k = c.costKnown
    return { note: k ? undefined : t('rep.noCost'),
      columns: [col(t('rep.period')), col(t('rep.revenue'), 'money'), ...(k ? [col(t('rep.costs'), 'money'), col(t('rep.margin'), 'money')] : []), col(t('rep.trips'), 'int')],
      rows: l.map((x) => [label(x.b, true), x.revenue, ...(k ? [x.cost, x.margin] : []), x.trips]), total: [t('bill.total'), c.revenue, ...(k ? [c.cost, c.margin] : []), c.trips],
      chart: <Columns format={m} axis={short} series={[{ name: t('rep.revenue'), tone: 1 }, ...(k ? [{ name: t('rep.costs'), tone: 2 as const }] : [])]} data={l.map((x) => ({ label: label(x.b, false), full: label(x.b, true), values: k ? [x.revenue, x.cost] : [x.revenue], extra: [...(k ? [[t('rep.margin'), m(x.margin)] as [string, string]] : []), [t('rep.trips'), num(x.trips)]] }))} /> }
  } },
  { id: 'costs', group: 'finance', icon: 'coins', by: ['vehicle'], build: ({ c, t, cur }) => {
    if (!c.costKnown) return { columns: [], rows: [], empty: t('rep.noCost') }
    const l = (['fuel', 'sub', 'estimated', 'tufu'] as const).map((k) => ({ k, v: c.costs[k] })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v)
    return { columns: [col(t('rep.cost')), col(t('bill.amount'), 'money'), col(t('rep.share'), 'pct'), col(t('rep.ofRevenue'), 'pct')], rows: l.map((x) => [t(`rep.cost.${x.k}`), x.v, x.v / c.cost, c.revenue ? x.v / c.revenue : null]), total: [t('bill.total'), c.cost, c.cost ? 1 : null, c.revenue ? c.cost / c.revenue : null], note: c.costs.estimated ? t('rep.estimatedHelp') : t('rep.estimatedOff'),
      chart: <HBars rows={l.map((x) => ({ name: t(`rep.cost.${x.k}`), value: x.v, text: fmt(x.v, 'money', cur), sub: `${fmt(x.v / c.cost, 'pct', cur)} ${t('rep.ofCosts')}` }))} /> }
  } },
  { id: 'cash', group: 'finance', icon: 'billing', by: ['client'], build: ({ d, r, f, t, cur }) => {
    const l = R.cash(d, r, f), m = (n: number) => fmt(n, 'money', cur), s = (k: 'billed' | 'paid' | 'open' | 'count') => l.reduce((a, x) => a + x[k], 0)
    return { columns: [col(t('rep.period')), col(t('bill.tab.bills'), 'int'), col(t('rep.billed'), 'money'), col(t('rep.collected'), 'money'), col(t('rep.open'), 'money')], rows: s('count') ? l.map((x) => [label(x.b, true), x.count, x.billed, x.paid, x.open]) : [], total: [t('bill.total'), s('count'), s('billed'), s('paid'), s('open')], note: t('rep.cashHelp'),
      chart: <Columns format={m} axis={short} series={[{ name: t('rep.billed'), tone: 1 }, { name: t('rep.collected'), tone: 2 }]} data={l.map((x) => ({ label: label(x.b, false), full: label(x.b, true), values: [Math.max(0, x.billed), Math.max(0, x.paid)], extra: [[t('rep.open'), m(x.open)]] }))} /> }
  } },
  { id: 'ageing', group: 'finance', icon: 'clock', by: ['client'], now: true, build: ({ d, f, t, cur }) => {
    const a = R.ageing(d, f)
    return { columns: [col(t('rep.delay')), col(t('bill.tab.bills'), 'int'), col(t('bill.amount'), 'money')], rows: a.total ? a.rows.map((x) => [t(`rep.age.${x.key}`), x.count, x.amount]) : [], total: [t('bill.total'), a.rows.reduce((s, x) => s + x.count, 0), a.total], empty: t('rep.nothingDue'),
      chart: <HBars rows={a.rows.map((x) => ({ name: t(`rep.age.${x.key}`), value: x.amount, text: fmt(x.amount, 'money', cur), bad: x.key !== 'due' && x.amount > 0 }))} /> }
  } },
  { id: 'uninvoiced', group: 'finance', icon: 'orders', by: ['client'], now: true, build: ({ d, f, t, cur }) => {
    const l = R.toInvoice(d, f)
    return { columns: [col(t('co.refShort')), col(t('f.client')), col(t('rep.agreed'), 'money'), col(t('rep.leftToInvoice'), 'money')], rows: l.map((x) => [x.name, x.client, x.price, x.left]), links: l.map((x) => `/orders/${x.id}`), total: [t('bill.total'), '', l.reduce((s, x) => s + x.price, 0), l.reduce((s, x) => s + x.left, 0)], empty: t('rep.allInvoiced'),
      chart: <HBars rows={l.slice(0, TOP).map((x) => ({ name: x.name, value: x.left, text: fmt(x.left, 'money', cur), sub: x.client }))} /> }
  } },
  { id: 'methods', group: 'finance', icon: 'subscription', by: ['client'], build: ({ c, t, cur }) => {
    const l = R.methodRows(c), n = (k: string) => (k ? t(`pm.${k}`) : t('rep.unknown'))
    return { columns: [col(t('pm.title')), col(t('bill.tab.bills'), 'int'), col(t('bill.amount'), 'money'), col(t('rep.share'), 'pct')], rows: l.map((x) => [n(x.key), x.count, x.amount, x.share]), chart: <HBars rows={l.map((x) => ({ name: n(x.key), value: x.amount, text: fmt(x.amount, 'money', cur), sub: fmt(x.share, 'pct', cur) }))} /> }
  } },
  { id: 'subs', group: 'finance', icon: 'subcontracting', by: ['client'], build: ({ d, c, t, cur }) => {
    const l = R.subRows(d, c)
    return { columns: [col(t('f.subcontractor')), col(t('rep.trips'), 'int'), col(t('rep.spent'), 'money'), col(t('rep.dueToPay'), 'money'), col(t('rep.margin'), 'money')], rows: l.map((x) => [x.name || t('rep.unknown'), x.count, x.amount, x.due, x.margin]), total: [t('bill.total'), ...(['count', 'amount', 'due'] as const).map((k) => l.reduce((s, x) => s + x[k], 0)), null],
      chart: <HBars rows={l.slice(0, TOP).map((x) => ({ name: x.name || t('rep.unknown'), value: x.amount, text: fmt(x.amount, 'money', cur), sub: x.due ? `${t('rep.dueToPay')} : ${fmt(x.due, 'money', cur)}` : undefined }))} /> }
  } },
  { id: 'clients', group: 'sales', icon: 'clients', by: ALL, build: ({ d, c, t, cur }) => {
    const l = R.clientRows(d, c)
    return { columns: [col(t('f.client')), col(t('rep.trips'), 'int'), col(t('rep.revenue'), 'money'), col(t('rep.share'), 'pct'), col(t('rep.avgTrip'), 'money'), col(t('rep.owed'), 'money')], rows: l.map((x) => [x.name || t('rep.noClient'), x.trips, x.revenue, x.share, x.avg, x.unpaid]), links: l.map((x) => (x.id ? `/clients/${x.id}` : null)),
      chart: <HBars rows={l.slice(0, TOP).map((x) => ({ name: x.name || t('rep.noClient'), value: x.revenue, text: fmt(x.revenue, 'money', cur), sub: `${fmt(x.share, 'pct', cur)} · ${t('rep.nTrips', { n: x.trips })}` }))} /> }
  } },
  { id: 'routes', group: 'sales', icon: 'map', by: ALL, build: ({ c, t, cur }) => {
    const l = R.routeRows(c)
    return { columns: [col(t('bill.route')), col(t('rep.trips'), 'int'), col(t('rep.revenue'), 'money'), col(t('rep.avgTrip'), 'money'), col(t('rep.perKm', { cur }), 'dec')], rows: l.map((x) => [x.name, x.trips, x.revenue, x.avg, x.perKm]),
      chart: <HBars rows={l.slice(0, TOP).map((x) => ({ name: x.name, value: x.revenue, text: fmt(x.revenue, 'money', cur), sub: `${t('rep.nTrips', { n: x.trips })}${x.perKm ? ` · ${fmt(x.perKm, 'dec', cur)} ${cur}/km` : ''}` }))} /> }
  } },
  { id: 'cargo', group: 'sales', icon: 'missions', by: ALL, build: ({ c, t, cur }) => {
    const l = R.cargoRows(c)
    return { columns: [col(t('f.cargo')), col(t('rep.trips'), 'int'), col(t('rep.revenue'), 'money')], rows: l.map((x) => [x.name || t('rep.unknown'), x.trips, x.revenue]), chart: <HBars rows={l.slice(0, TOP).map((x) => ({ name: x.name || t('rep.unknown'), value: x.revenue, text: fmt(x.revenue, 'money', cur), sub: t('rep.nTrips', { n: x.trips }) }))} /> }
  } },
  { id: 'market', group: 'sales', icon: 'market', by: [], build: ({ d, r, t, cur }) => {
    const l = R.marketRows(d, r)
    return { columns: [col(t('market.company')), col(t('rep.deals'), 'int'), col(t('rep.value'), 'money'), col(t('bill.fee'), 'money')], rows: l.map((x) => [x.name, x.count, x.value, x.fee]), total: [t('bill.total'), ...(['count', 'value', 'fee'] as const).map((k) => l.reduce((s, x) => s + x[k], 0))], empty: t('rep.noDeal'),
      chart: <HBars rows={l.slice(0, TOP).map((x) => ({ name: x.name, value: x.value, text: fmt(x.value, 'money', cur), sub: `${t('bill.fee')} : ${cashText(x.fee, cur)}` }))} /> }
  } },
  { id: 'vehicles', group: 'fleet', wide: true, icon: 'fleet', by: ALL, build: ({ d, r, f, c, t, cur }) => {
    const k = c.costKnown, l = R.vehicleRows(d, r, c, f).filter((x) => x.trips || (k && x.cost))
    return { columns: [col(t('f.vehicle')), col(t('rep.trips'), 'int'), col(t('rep.revenue'), 'money'), ...(k ? [col(t('nav.fuel'), 'money'), col(t('rep.costs'), 'money'), col(t('rep.margin'), 'money'), col(t('rep.rate'), 'pct'), col('L/100 km', 'dec')] : []), col('km', 'int')], note: k ? undefined : t('rep.noCost'),
      rows: l.map((x) => [x.name, x.trips, x.revenue, ...(k ? [x.fuel, x.cost, x.margin, x.rate, x.cons] : []), x.km]), links: l.map((x) => `/fleet/${x.id}`),
      chart: <HBars rows={l.slice(0, 8).map((x) => ({ name: <bdi dir="ltr">{x.name}</bdi>, value: x.revenue, text: fmt(x.revenue, 'money', cur), bad: k && x.margin < 0, sub: k ? `${t('rep.margin')} : ${fmt(x.margin, 'money', cur)}${x.rate != null ? ` (${fmt(x.rate, 'pct', cur)})` : ''} · ${t('rep.nTrips', { n: x.trips })}` : t('rep.nTrips', { n: x.trips }) }))} /> }
  } },
  { id: 'usage', group: 'fleet', icon: 'live', by: ['vehicle'], build: ({ d, r, f, c, t, cur }) => {
    const l = [...R.vehicleRows(d, r, c, { vehicle: f.vehicle })].sort((a, b) => b.usage - a.usage)
    return { columns: [col(t('f.vehicle')), col(t('rep.busyDays'), 'int'), col(t('rep.usage'), 'pct'), col(t('f.status'))], rows: l.map((x) => [x.name, x.busy, x.usage, t(`vstatus.${x.status}`)]), links: l.map((x) => `/fleet/${x.id}`), note: t('rep.usageHelp'),
      chart: <HBars max={1} rows={l.slice(0, 8).map((x) => ({ name: <bdi dir="ltr">{x.name}</bdi>, value: x.usage, text: fmt(x.usage, 'pct', cur), sub: t('rep.nDays', { n: x.busy }) }))} /> }
  } },
  { id: 'drivers', group: 'fleet', icon: 'drivers', by: ALL, build: ({ d, r, c, t, cur }) => {
    const l = R.driverRows(d, r, c)
    return { columns: [col(t('f.driver')), col(t('rep.trips'), 'int'), col(t('rep.revenue'), 'money'), col('km', 'int'), col(t('rep.onTime'), 'pct'), col(t('rep.avgHours'), 'dec'), col(t('rep.cancelled'), 'int')], rows: l.map((x) => [x.name || t('rep.unknown'), x.trips, x.revenue, x.km, x.onTime, x.hours, x.cancelled]),
      chart: <HBars rows={l.slice(0, TOP).map((x) => ({ name: x.name || t('rep.unknown'), value: x.revenue, text: fmt(x.revenue, 'money', cur), sub: `${t('rep.nTrips', { n: x.trips })}${x.onTime != null ? ` · ${t('rep.onTime')} : ${fmt(x.onTime, 'pct', cur)}` : ''}` }))} /> }
  } },
  { id: 'fuel', group: 'fleet', icon: 'fuel', by: ['vehicle'], build: ({ d, r, f, c, t, cur }) => {
    const l = R.trend(d, r, { vehicle: f.vehicle }), T = R.fuelTotals(c)
    return { columns: [col(t('rep.period')), col(t('f.liters'), 'int'), col(t('bill.amount'), 'money'), col(t('rep.ppl', { cur }), 'dec')], rows: l.some((x) => x.liters) ? l.map((x) => [label(x.b, true), x.liters, x.fuel, x.liters ? x.fuel / x.liters : null]) : [], total: [t('bill.total'), T.liters, T.amount, T.ppl],
      chart: <Columns format={(n) => fmt(n, 'money', cur)} axis={short} series={[{ name: t('nav.fuel'), tone: 1 }]} data={l.map((x) => ({ label: label(x.b, false), full: label(x.b, true), values: [x.fuel], extra: [[t('f.liters'), num(x.liters)], ...(x.liters ? [[t('rep.ppl', { cur }), num(x.fuel / x.liters, 2)] as [string, string]] : [])] }))} /> }
  } },
  { id: 'stations', group: 'fleet', icon: 'pin', by: ['vehicle'], build: ({ c, t, cur }) => {
    const l = R.stationRows(c)
    return { columns: [col(t('f.station')), col(t('rep.fills'), 'int'), col(t('f.liters'), 'int'), col(t('bill.amount'), 'money'), col(t('rep.ppl', { cur }), 'dec')], rows: l.map((x) => [x.name || t('rep.unknown'), x.count, x.liters, x.amount, x.ppl]),
      chart: <HBars rows={l.slice(0, TOP).map((x) => ({ name: x.name || t('rep.unknown'), value: x.amount, text: fmt(x.amount, 'money', cur), sub: `${num(x.liters)} L · ${num(x.ppl, 2)} ${cur}/L` }))} /> }
  } },
  { id: 'expiries', group: 'fleet', icon: 'bell', by: [], now: true, build: ({ d, t }) => {
    const l = R.expiries(d, PAPERS)
    return { columns: [col(t('rep.who')), col(t('rep.paper')), col(t('rep.expires'), 'date'), col(t('rep.daysLeft'), 'int')], rows: l.map((x) => [x.name, t(x.what), x.date, x.days]), empty: t('rep.noExpiry') }
  } },
  { id: 'status', group: 'operations', icon: 'missions', by: ALL, build: ({ d, r, f, c, t, cur }) => {
    const o = R.operations(d, r, f, c)
    return { columns: [col(t('f.status')), col(t('nav.missions'), 'int'), col(t('rep.share'), 'pct')], rows: o.total ? o.st.map((x) => [t(`status.${x.key}`), x.count, x.count / o.total]) : [], total: [t('bill.total'), o.total, null], note: c.started ? t('rep.startHelp', { pct: fmt(c.onTime / c.started, 'pct', cur), n: c.started }) : undefined,
      chart: <HBars rows={o.st.map((x) => ({ name: t(`status.${x.key}`), value: x.count, text: num(x.count), bad: x.key === 'cancelled' && x.count > 0, sub: o.total ? fmt(x.count / o.total, 'pct', cur) : undefined }))} /> }
  } },
  { id: 'weekday', group: 'operations', icon: 'dashboard', by: ALL, build: ({ d, r, f, c, t, cur }) => {
    const o = R.operations(d, r, f, c), n = (i: number, w: 'short' | 'long') => new Date(2024, 0, 1 + i).toLocaleDateString(dateLocale(), { weekday: w })
    return { columns: [col(t('rep.weekday')), col(t('rep.trips'), 'int'), col(t('rep.revenue'), 'money')], rows: c.trips ? o.week.map((x) => [n(x.day, 'long'), x.count, x.revenue]) : [],
      chart: <Columns format={num} axis={num} series={[{ name: t('rep.trips'), tone: 1 }]} data={o.week.map((x) => ({ label: n(x.day, 'short'), full: n(x.day, 'long'), values: [x.count], extra: [[t('rep.revenue'), fmt(x.revenue, 'money', cur)]] }))} /> }
  } },
  { id: 'cancel', group: 'operations', icon: 'ban', by: ALL, build: ({ d, r, f, c, t, cur }) => {
    const o = R.operations(d, r, f, c)
    return { columns: [col(t('cancel.reason')), col(t('nav.missions'), 'int'), col(t('rep.lost'), 'money')], rows: o.why.map((x) => [x.name || t('rep.unknown'), x.count, x.lost]), empty: t('rep.noCancel'),
      chart: <HBars rows={o.why.slice(0, TOP).map((x) => ({ name: x.name || t('rep.unknown'), value: x.count, text: num(x.count), sub: `${t('rep.lost')} : ${fmt(x.lost, 'money', cur)}` }))} /> }
  } },
]
export const IDS = ['summary', 'insights', ...MODULES.map((m) => m.id)]

/** Fichier CSV lisible par Excel : séparateur « ; », nombres sans mise en forme ; un texte ne peut pas devenir une formule. */
export function csv(res: Result) {
  const q = (v: Cell, k: Kind) => (v == null ? '' : typeof v === 'number' ? String(k === 'pct' ? Math.round(v * 1000) / 1000 : Math.round(v * 100) / 100).replace('.', ',') : `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`)
  return '\ufeff' + [res.columns.map((c) => q(c.label, 'text')).join(';'), ...[...res.rows, ...(res.total && res.rows.length ? [res.total] : [])].map((r) => r.map((v, i) => q(v, res.columns[i].kind)).join(';'))].join('\r\n')
}
