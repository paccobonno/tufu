import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { dateLocale, daysUntil, day, money } from '../lib/i18n'
import { useLivePositions } from '../lib/useLivePositions'
import { duration, liveRows } from '../lib/live'
import type { Driver, FuelVoucher, Invoice, Mission, Vehicle } from '../lib/types'
import { useProfile } from '../lib/session'
import { useSettings } from '../lib/settings'
import { supabase } from '../lib/supabase'
import { ago, NOTIF_COLS, notifText, type Notif } from '../lib/notifications'
import LiveMap from '../components/LiveMap'
import LiveList from '../components/LiveList'
import PageHead from '../components/PageHead'
import NpsCard from '../components/NpsCard'
import Icon from '../components/Icon'
import { paperDates } from '../lib/entities'
import truck from '../assets/truck-dusk.webp'

const H = 3600e3, D = 24 * H
const RANGES = { d1: D, d7: 7 * D, d30: 30 * D } as const
type Range = keyof typeof RANGES
const ts = (s: string | null | undefined) => (s ? Date.parse(s) : NaN)
/** Découpe [début, fin] en n tranches. */
const slices = (from: number, to: number, n: number) => Array.from({ length: n }, (_, i) => [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n] as const)

const pts = (v: number[], w: number, h: number, pad = 3) => {
  const max = Math.max(...v), min = Math.min(0, ...v), k = max - min || 1
  return v.map((y, i) => [pad + (i * (w - 2 * pad)) / Math.max(1, v.length - 1), h - pad - ((y - min) / k) * (h - 2 * pad)] as const)
}

function Kpi({ icon, tone, value, label, series, delta }: { icon: string; tone: string; value: ReactNode; label: string; series?: number[]; delta?: string | null }) {
  const p = series && series.some((x) => x > 0) ? pts(series, 64, 24) : null
  const l = p?.map((x) => x.map((n) => n.toFixed(1)).join(',')).join(' ')
  return (
    <div className={`kc2 ${tone}`}><div className="kin">
      <span className="ki"><Icon name={icon} size={26} /></span>
      <div className="kv2"><b>{value}</b><span>{label}</span></div>
      <span className="kt">
        {delta && <em dir="ltr">{delta}</em>}
        {p && <svg viewBox="0 0 64 24" aria-hidden="true"><polygon points={`3,24 ${l} 61,24`} /><polyline points={l} /></svg>}
      </span>
    </div></div>
  )
}

function Area({ data }: { data: { label: string; value: number }[] }) {
  const p = pts(data.map((d) => d.value), 340, 110, 8), l = p.map((x) => x.map((n) => n.toFixed(1)).join(',')).join(' ')
  return (
    <figure className="area" dir="ltr">
      <svg viewBox="0 0 340 118" role="img" aria-label={data.map((d) => `${d.label} : ${d.value}`).join(', ')}>
        <defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#10b26b" stopOpacity=".35" /><stop offset="1" stopColor="#10b26b" stopOpacity="0" /></linearGradient></defs>
        <polygon points={`8,112 ${l} 332,112`} fill="url(#ag)" /><polyline points={l} fill="none" stroke="#10b26b" strokeWidth="2.5" strokeLinejoin="round" />
        {p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill="var(--card)" stroke="#10b26b" strokeWidth="2.5"><title>{`${data[i].label} : ${data[i].value}`}</title></circle>)}
      </svg>
      <figcaption><span>{data[0]?.label}</span><span>{data[data.length - 1]?.label}</span></figcaption>
    </figure>
  )
}

function Donut({ parts, total, label }: { parts: { key: string; label: string; n: number; color: string }[]; total: number; label: string }) {
  const R = 46, C = 2 * Math.PI * R
  let off = 0
  return (
    <div className="donut">
      <div className="dring">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r={R} fill="none" stroke="var(--line)" strokeWidth="17" />
          {total > 0 && parts.filter((x) => x.n).map((x) => { const len = (x.n / total) * C; const el = <circle key={x.key} cx="60" cy="60" r={R} fill="none" stroke={x.color} strokeWidth="17" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 60 60)" />; off += len; return el })}
        </svg>
        <div><b>{total}</b><span>{label}</span></div>
      </div>
      <ul>{parts.map((x) => <li key={x.key}><i style={{ background: x.color }} />{x.label}<b dir="ltr">{total ? Math.round((x.n / total) * 100) : 0} %</b></li>)}</ul>
    </div>
  )
}

function Now() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 15_000); return () => clearInterval(i) }, [])
  return <span className="pill now"><Icon name="clock" size={22} /><span>{day(now.toISOString())}<br />{now.toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })}</span></span>
}

export default function Dashboard() {
  const { t } = useTranslation()
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const drivers = useTable<Driver>('drivers', '*', 'full_name').rows
  const mt = useTable<Mission>('missions', '*, clients(name)', 'planned_at'), missions = mt.rows
  const invoices = useTable<Invoice>('invoices', '*', 'issued_at').rows  // vide pour un opérateur (RLS)
  const fuel = useTable<FuelVoucher>('fuel_vouchers', '*', 'filled_at').rows
  const owner = useProfile().role === 'owner'
  const { settings } = useSettings()
  const alertDays = settings?.alert_days ?? 30
  const positions = useLivePositions()
  const [sel, setSel] = useState<string | null>(null)
  const [range, setRange] = useState<Range>('d30')
  const [perf, setPerf] = useState<'d7' | 'd30'>('d7')
  const [ann, setAnn] = useState<{ title: string; body: string } | null>(null)
  const [acts, setActs] = useState<Notif[]>([])
  const { reload } = mt
  useEffect(() => { supabase.from('announcements').select('title, body').order('created_at', { ascending: false }).limit(1).maybeSingle().then(({ data }) => setAnn(data)) }, [])
  useEffect(() => {
    const load = () => supabase.from('notifications').select(NOTIF_COLS).eq('scope', 'app').order('created_at', { ascending: false }).limit(4).then(({ data }) => setActs((data ?? []) as Notif[]))
    load()
    const ch = supabase.channel('dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'missions' }, () => { reload() })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => { load() }).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [reload])

  const rows = useMemo(() => liveRows(vehicles, missions, drivers, positions), [vehicles, missions, drivers, positions])
  const alerts = vehicles.filter((v) => paperDates(v as unknown as Record<string, unknown>).some((d) => { const n = daysUntil(d); return n != null && n <= alertDays })).length

  const k = useMemo(() => {
    const now = Date.now(), span = RANGES[range], from = now - span, prev = from - span, cut = slices(from, now, 8)
    const delivered = missions.filter((m) => m.status === 'delivered' && m.delivered_at)
    const within = (x: number, a: number, b: number) => x > a && x <= b
    // Missions en cours à un instant donné (les annulées, sans heure d'annulation, sont exclues)
    const running = (at: number) => missions.filter((m) => m.status !== 'cancelled' && ts(m.started_at) <= at && !(ts(m.delivered_at) <= at)).length
    const active = missions.filter((m) => m.status === 'en_route' || m.status === 'paused').length
    const rate = (a: number, b: number) => {
      const ok = delivered.filter((m) => within(ts(m.delivered_at), a, b)).length, ko = missions.filter((m) => m.status === 'cancelled' && within(ts(m.planned_at), a, b)).length
      return ok + ko ? (ok / (ok + ko)) * 100 : null
    }
    const delay = (a: number, b: number) => {
      const l = delivered.filter((m) => within(ts(m.delivered_at), a, b)).map((m) => (ts(m.delivered_at) - ts(m.started_at)) / 60e3).filter((x) => x > 0)
      return l.length ? l.reduce((s, x) => s + x, 0) / l.length : null
    }
    const liters = (a: number, b: number) => fuel.filter((f) => within(ts(f.filled_at), a, b)).reduce((s, f) => s + Number(f.liters), 0)
    const rev = (a: number, b: number) => invoices.filter((i) => (i.kind ?? 'invoice') === 'invoice' && i.status !== 'cancelled' && i.status !== 'draft' && within(ts(i.issued_at) + 12 * H, a, b + 12 * H)).reduce((s, i) => s + Number(i.amount_ht), 0)
    const pct = (c: number | null, p: number | null) => { if (c == null || !p) return null; const d = Math.round(((c - p) / p) * 100); return `${d > 0 ? '+' : ''}${d} %` }
    const r1 = rate(from, now), r0 = rate(prev, from), dp = r1 != null && r0 != null ? Math.round(r1 - r0) : null
    return {
      active, activeS: cut.map(([, b]) => running(b)), activeD: pct(active, running(from)),
      rate: r1, rateS: cut.map(([a, b]) => rate(a, b) ?? 0), rateD: dp == null ? null : `${dp > 0 ? '+' : ''}${dp} pts`,
      delay: delay(from, now), delayS: cut.map(([a, b]) => delay(a, b) ?? 0), delayD: pct(delay(from, now), delay(prev, from)),
      liters: liters(from, now), litersS: cut.map(([a, b]) => liters(a, b)), litersD: pct(liters(from, now), liters(prev, from)),
      rev: rev(from, now), revS: cut.map(([a, b]) => rev(a, b)), revD: pct(rev(from, now), rev(prev, from)),
    }
  }, [missions, fuel, invoices, range])

  const chart = useMemo(() => {
    const end = new Date(); end.setHours(24, 0, 0, 0)
    const n = perf === 'd7' ? 7 : 10, step = perf === 'd7' ? D : 3 * D, from = end.getTime() - n * step
    const count = (a: number, b: number) => missions.filter((m) => m.status === 'delivered' && ts(m.delivered_at) >= a && ts(m.delivered_at) < b).length
    const data = slices(from, end.getTime(), n).map(([a, b]) => ({ label: new Date(a).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' }), value: count(a, b) }))
    return { data, total: count(from, end.getTime()), before: count(from - n * step, from) }
  }, [missions, perf])

  const split = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const from = Date.now() - RANGES[range]
    const l = missions.filter((m) => m.status !== 'cancelled' && (ts(m.planned_at) >= from || m.status === 'en_route' || m.status === 'paused'))
    const late = (m: Mission) => m.status === 'planned' && ts(m.planned_at) < today.getTime()
    return { total: l.length, parts: [
      { key: 'run', label: t('dash.running'), n: l.filter((m) => m.status === 'en_route' || m.status === 'paused').length, color: '#10b26b' },
      { key: 'plan', label: t('status.planned'), n: l.filter((m) => m.status === 'planned' && !late(m)).length, color: '#0a6cff' },
      { key: 'done', label: t('status.delivered'), n: l.filter((m) => m.status === 'delivered').length, color: '#7c5cf0' },
      { key: 'late', label: t('dash.late'), n: l.filter(late).length, color: '#ff9417' },
    ] }
  }, [missions, range, t])
  const diff = chart.total - chart.before

  return (
    <>
      <PageHead title={t('nav.dashboard')} sub={t('dash.sub')}>
        <div>
          <Now />
          <select className="psel" value={range} onChange={(e) => setRange(e.target.value as Range)} aria-label={t('dash.period')}>{(Object.keys(RANGES) as Range[]).map((r) => <option key={r} value={r}>{t(`dash.${r}`)}</option>)}</select>
          <Link className="btn em" to="/missions?new=1"><Icon name="plus" size={18} />{t('missions.new')}</Link>
        </div>
      </PageHead>
      {ann && <div className="ann"><b>{ann.title}</b> · {ann.body}</div>}
      <NpsCard />
      <div className="kps">
        <Kpi icon="fleet" tone="blue" value={k.active} label={t('kpi.active')} series={k.activeS} delta={k.activeD} />
        <Kpi icon="pin" tone="green" value={k.rate == null ? '—' : `${Math.round(k.rate)} %`} label={t('dash.rate')} series={k.rateS} delta={k.rateD} />
        <Kpi icon="clock" tone="blue" value={k.delay == null ? '—' : <bdi dir="ltr">{duration(k.delay)}</bdi>} label={t('dash.delay')} series={k.delayS} delta={k.delayD} />
        <Kpi icon="fuel" tone="orange" value={<bdi dir="ltr">{money(k.liters)} L</bdi>} label={t('dash.fuel')} series={k.litersS} delta={k.litersD} />
        {owner
          ? <Kpi icon="coins" tone="violet" value={<bdi dir="ltr">{money(k.rev)} MAD</bdi>} label={t('dash.revenue')} series={k.revS} delta={k.revD} />
          : <Kpi icon="check" tone="violet" value={`${vehicles.filter((v) => v.status === 'available').length}/${vehicles.length}`} label={t('kpi.available')} />}
      </div>
      {alerts > 0 && <Link to="/fleet" className="falert"><Icon name="bell" size={18} />{t('kpi.alerts')} : <b>{alerts}</b><Icon name="arrow" size={16} /></Link>}
      <div className="g2 live">
        <LiveMap rows={rows} selected={sel} onSelect={setSel} height={470} />
        <LiveList rows={rows} selected={sel} onSelect={setSel} />
      </div>
      <div className="dgrid4">
        <section className="card">
          <div className="ch"><h2><Icon name="reports" size={20} />{t('dash.perf')}</h2><select className="psel sm" value={perf} onChange={(e) => setPerf(e.target.value as 'd7' | 'd30')} aria-label={t('dash.period')}><option value="d7">{t('dash.d7')}</option><option value="d30">{t('dash.d30')}</option></select></div>
          <div className="big"><b>{chart.total}</b><span>{t('dash.delivered')}</span><em className={diff < 0 ? 'neg' : 'pos'}><bdi dir="ltr">{diff > 0 ? '+' : ''}{diff}</bdi> {t('dash.vsPrev')}</em></div>
          <Area data={chart.data} />
        </section>
        <section className="card">
          <div className="ch"><h2><Icon name="dashboard" size={20} />{t('dash.split')}</h2></div>
          <Donut parts={split.parts} total={split.total} label={t('nav.missions')} />
        </section>
        <section className="card">
          <div className="ch"><h2><Icon name="optim" size={20} />{t('dash.activity')}</h2><button className="more" onClick={() => dispatchEvent(new Event('tufu-notifications'))}>{t('dash.seeAll')}<Icon name="arrow" size={16} /></button></div>
          <ul className="acl">{acts.map((n) => <li key={n.id} className={n.tone}><small>{ago(n.created_at)}</small><span>{n.link ? <Link to={n.link}>{notifText(n, t)}</Link> : notifText(n, t)}</span></li>)}</ul>
          {!acts.length && <p className="nempty">{t('nt.none')}</p>}
        </section>
        <Link to="/live" className="promo" aria-label={t('nav.live')}><img src={truck} alt="" /><b>TUFU</b><span>{t('dash.tagline')}</span><i><Icon name="arrow" size={20} /></i></Link>
      </div>
    </>
  )
}
