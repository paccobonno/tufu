import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Bill, Fee } from '../lib/bills'
import { useTable } from '../lib/data'
import i18n, { day } from '../lib/i18n'
import * as R from '../lib/reports'
import { csv, fmt, GROUPS, IDS, MODULES, type Ctx, type Module, type Result } from '../lib/reportModules'
import { useProfile } from '../lib/session'
import { useSettings } from '../lib/settings'
import { supabase } from '../lib/supabase'
import type { ClientOrder, Driver, FuelVoucher, Invoice, Mission, Vehicle } from '../lib/types'
import Icon from '../components/Icon'
import PageHead from '../components/PageHead'

interface Prefs { hidden: string[]; order: string[]; tables: string[]; preset: R.Preset; compare: R.Compare }
const DEFAULT: Prefs = { hidden: [], order: IDS, tables: [], preset: 'd30', compare: 'prev' }
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && IDS.includes(x)) : [])
/** Préférences lues en base : un module ajouté plus tard apparaît à la fin, un module supprimé est ignoré. */
const tidy = (p: Partial<Prefs> | null | undefined): Prefs => ({
  hidden: list(p?.hidden), tables: list(p?.tables), order: [...new Set([...list(p?.order), ...IDS])],
  preset: p?.preset && p.preset !== 'custom' && R.PRESETS.includes(p.preset) ? p.preset : 'd30', compare: p?.compare && R.COMPARE.includes(p.compare) ? p.compare : 'prev',
})

export default function Reports() {
  const { t } = useTranslation()
  const me = useProfile()
  const { settings } = useSettings()
  const missions = useTable<Mission>('missions', '*', 'planned_at'), fuel = useTable<FuelVoucher>('fuel_vouchers', '*', 'filled_at'), invoices = useTable<Invoice>('invoices', '*', 'issued_at')
  const orders = useTable<R.SubOrder>('transport_orders', '*', 'created_at'), clientOrders = useTable<ClientOrder>('client_orders', '*', 'created_at')
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate'), drivers = useTable<Driver>('drivers', '*', 'full_name'), clients = useTable<{ id: string; name: string }>('clients', 'id, name', 'name'), subs = useTable<{ id: string; name: string }>('subcontractors', 'id, name', 'name')
  const fees = useTable<Fee>('platform_fees', '*', 'created_at'), bills = useTable<Bill>('platform_invoices', '*', 'created_at')
  const all = [missions, fuel, invoices, orders, clientOrders, vehicles, drivers, clients, subs, fees, bills]
  const loading = all.some((x) => x.loading), failed = all.some((x) => x.error)

  const [prefs, setPrefs] = useState<Prefs>(DEFAULT)
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null)
  const [f, setF] = useState<R.Filters>({})
  const [tab, setTab] = useState<string>('all')
  const [edit, setEdit] = useState(false)
  const [msg, setMsg] = useState('')
  const [company, setCompany] = useState({ name: '', currency: 'MAD' })
  const touched = useRef(false)
  useEffect(() => {
    supabase.from('user_prefs').select('reports').eq('user_id', me.id).maybeSingle().then(({ data }) => { if (data && !touched.current) setPrefs(tidy(data.reports as Partial<Prefs>)) })
    supabase.from('companies').select('name, currency').eq('id', me.company_id).maybeSingle().then(({ data }) => { if (data) setCompany(data) })
  }, [me.id, me.company_id])
  // Enregistré peu après le dernier changement, pas à chaque clic
  useEffect(() => {
    if (!touched.current) return
    const timer = setTimeout(async () => { const { error } = await supabase.from('user_prefs').upsert({ user_id: me.id, reports: prefs, updated_at: new Date().toISOString() }, { onConflict: 'user_id' }); if (error) setMsg(t('rep.notSaved')) }, 700)
    return () => clearTimeout(timer)
  }, [prefs, me.id, t])
  const change = useCallback((p: Partial<Prefs>) => { touched.current = true; setPrefs((x) => ({ ...x, ...p })) }, [])
  const flip = (k: 'hidden' | 'tables', id: string) => change({ [k]: prefs[k].includes(id) ? prefs[k].filter((x) => x !== id) : [...prefs[k], id] })

  const d = useMemo<R.Data>(() => ({
    missions: missions.rows, fuel: fuel.rows, invoices: invoices.rows, orders: orders.rows, clientOrders: clientOrders.rows, vehicles: vehicles.rows, drivers: drivers.rows, clients: clients.rows, subs: subs.rows,
    // Un administrateur de la plateforme lit aussi les factures des autres sociétés : ici, seulement les siennes
    fees: fees.rows.filter((x) => x.company_id === me.company_id), bills: bills.rows.filter((x) => x.company_id === me.company_id), settings,
  }), [missions.rows, fuel.rows, invoices.rows, orders.rows, clientOrders.rows, vehicles.rows, drivers.rows, clients.rows, subs.rows, fees.rows, bills.rows, settings, me.company_id])
  const preset: R.Preset = custom ? 'custom' : prefs.preset
  const r = useMemo(() => R.rangeOf(preset, custom ?? undefined), [preset, custom])
  const first = useMemo(() => R.firstDay(d), [d])
  const wanted = useMemo(() => R.compareRange(r, preset, prefs.compare), [r, preset, prefs.compare])
  const pr = wanted && R.covered(first, wanted) ? wanted : null
  const c = useMemo(() => R.core(d, r, f), [d, r, f]), p = useMemo(() => (pr ? R.core(d, pr, f) : null), [d, pr, f])
  const cur = company.currency
  const ctx = useMemo<Ctx>(() => ({ d, r, f, c, t, cur }), [d, r, f, c, t, cur])
  const notes = useMemo(() => R.insights(d, r, f, c, p).map((n) => ({ ...n, text: t(`rep.in.${n.key}`, { name: `\u2068${n.name ?? ''}\u2069`, amount: `\u2068${fmt(n.money ?? 0, 'money', cur)}\u2069`, pct: `\u2068${fmt(n.pct ?? 0, 'pct', cur)}\u2069`, n: n.n ?? 0 }) })), [d, r, f, c, p, t, cur])

  const span = (x: R.Range) => { const a = R.isoDay(x.from), b = R.isoDay(new Date(+x.to - 1)); return a === b ? day(a) : `${day(a)} – ${day(b)}` }
  const pick = (v: string) => { if (v === 'custom') setCustom({ from: R.isoDay(r.from), to: R.isoDay(new Date(+r.to - 1)) }); else { setCustom(null); change({ preset: v as R.Preset }) } }
  const set = (k: keyof R.Filters, v: string) => setF((x) => ({ ...x, [k]: v || undefined }))
  const filtered = Object.values(f).some(Boolean)

  // [clé, valeur, valeur d'avant, format, une hausse est-elle bonne ?]
  const ratio = (a: number, b: number) => (b ? a / b : null)
  const kpis: [string, number | null, number | null | undefined, 'money' | 'int' | 'pct' | 'dec', boolean | null][] = [
    ['revenue', c.revenue, p?.revenue, 'money', true],
    ...(c.costKnown ? [['costs', c.cost, p?.cost, 'money', false], ['margin', c.margin, p?.margin, 'money', true], ['rate', ratio(c.margin, c.revenue), p && ratio(p.margin, p.revenue), 'pct', true]] as [string, number | null, number | null | undefined, 'money' | 'pct', boolean][] : []),
    ['trips', c.trips, p?.trips, 'int', true],
    ['avgTrip', ratio(c.revenue, c.trips), p && ratio(p.revenue, p.trips), 'money', true],
    ['perKm', ratio(c.kmRevenue, c.km), p && ratio(p.kmRevenue, p.km), 'dec', true],
    ['onTime', ratio(c.onTime, c.started), p && ratio(p.onTime, p.started), 'pct', true],
    ...(c.costKnown ? [] : [['km', c.km, p?.km, 'int', null], ['avgHours', c.hours, p?.hours, 'dec', null], ['cancelled', c.cancelled.length, p?.cancelled.length, 'int', false]] as [string, number | null, number | null | undefined, 'int' | 'dec', boolean | null][]),
  ]
  const delta = (now: number | null, was: number | null | undefined, k: string) => {
    if (!p || now == null || was == null) return null
    if (k === 'pct') { const n = Math.round((now - was) * 100); return { n, text: `${n > 0 ? '+' : ''}${n} pts` } }
    if (!was) return null
    const n = Math.round(((now - was) / Math.abs(was)) * 100); return { n, text: `${n > 0 ? '+' : ''}${n} %` }
  }

  const shown = prefs.order.filter((id) => !prefs.hidden.includes(id)), mods = shown.map((id) => MODULES.find((m) => m.id === id)).filter((m): m is Module => !!m && (tab === 'all' || m.group === tab))
  // Deux modules côte à côte ; un module seul sur sa ligne prend toute la largeur
  const wide = new Map<string, boolean>()
  for (let i = 0; i < mods.length; i++) { if (mods[i].wide) wide.set(mods[i].id, true); else if (mods[i + 1] && !mods[i + 1].wide) { wide.set(mods[i].id, false); wide.set(mods[i + 1].id, false); i++ } else wide.set(mods[i].id, true) }
  const built = useMemo(() => new Map(loading ? [] : MODULES.map((m) => [m.id, m.build(ctx)])), [ctx, loading])

  const file = `${i18n.getFixedT('fr')('nav.reports')}-${R.isoDay(r.from)}-${R.isoDay(new Date(+r.to - 1))}`
  const download = (m: Module, res: Result) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv(res)], { type: 'text/csv;charset=utf-8' })); a.download = `${file}-${m.id}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  const filterText = () => ([['client', clients.rows.find((x) => x.id === f.client)?.name], ['vehicle', vehicles.rows.find((x) => x.id === f.vehicle)?.plate], ['driver', drivers.rows.find((x) => x.id === f.driver)?.full_name]] as const).filter(([, v]) => v).map(([k, v]) => `${t(`f.${k}`)} : ${v}`).join('  |  ')
  const pdf = async () => {
    setMsg('')
    try {
      const { downloadReportPdf } = await import('../lib/reportPdf')
      // L'arabe n'est pas géré par les polices PDF standard : le document sort en français
      const lng = i18n.language, ar = lng === 'ar'
      if (ar) await i18n.changeLanguage('fr')
      try {
        const tt = i18n.getFixedT(ar ? 'fr' : lng), x: Ctx = { ...ctx, t: tt as Ctx['t'] }
        downloadReportPdf({
          title: tt('nav.reports'), company: company.name, period: span(r), filters: filterText(), file, cur,
          kpis: shown.includes('summary') ? kpis.map(([k, a, b, kind]) => [tt(`rep.k.${k}`, { cur }), fmt(a, kind, cur), delta(a, b, kind)?.text ?? '']) : [],
          noteTitle: tt('rep.m.insights'), notes: shown.includes('insights') ? R.insights(d, r, f, c, p).map((n) => tt(`rep.in.${n.key}`, { name: n.name ?? '', amount: fmt(n.money ?? 0, 'money', cur), pct: fmt(n.pct ?? 0, 'pct', cur), n: n.n ?? 0 })) : [],
          parts: mods.map((m) => ({ title: tt(`rep.m.${m.id}`), res: m.build(x) })), more: (n) => tt('rep.more', { n }),
        })
      } finally { if (ar) await i18n.changeLanguage(lng) }
    } catch (e) { console.error('pdf', e); setMsg(t('err.generic')) }
  }

  return (
    <>
      <PageHead title={t('nav.reports')} sub={`${span(r)}${pr ? ` · ${t('rep.vs')} ${span(pr)}` : ''}`}>
        <div><button className="btn ghost" onClick={() => setEdit(true)}><Icon name="sliders" size={18} /> {t('rep.customise')}</button><button className="btn em" disabled={loading} onClick={pdf}><Icon name="download" size={18} /> PDF</button></div>
      </PageHead>

      <div className="card rbar">
        <label><span>{t('rep.period')}</span><select value={preset} onChange={(e) => pick(e.target.value)}>{R.PRESETS.map((k) => <option key={k} value={k}>{t(`rep.p.${k}`)}</option>)}</select></label>
        {custom && <>
          <label><span>{t('rep.from')}</span><input type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} /></label>
          <label><span>{t('rep.to')}</span><input type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} /></label>
        </>}
        <label><span>{t('rep.compare')}</span><select value={prefs.compare} onChange={(e) => change({ compare: e.target.value as R.Compare })}>{R.COMPARE.map((k) => <option key={k} value={k}>{t(`rep.c.${k}`)}</option>)}</select></label>
        <label><span>{t('f.client')}</span><select value={f.client ?? ''} onChange={(e) => set('client', e.target.value)}><option value="">{t('rep.all')}</option>{clients.rows.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label><span>{t('f.vehicle')}</span><select value={f.vehicle ?? ''} onChange={(e) => set('vehicle', e.target.value)}><option value="">{t('rep.all')}</option>{vehicles.rows.map((x) => <option key={x.id} value={x.id}>{x.plate}</option>)}</select></label>
        <label><span>{t('f.driver')}</span><select value={f.driver ?? ''} onChange={(e) => set('driver', e.target.value)}><option value="">{t('rep.all')}</option>{drivers.rows.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</select></label>
        {filtered && <button type="button" className="btn ghost sm" onClick={() => setF({})}>{t('rep.clear')}</button>}
      </div>
      {msg && <p className="errbox" role="alert">{msg}</p>}
      {failed && <p className="errbox" role="alert">{t('rep.partial')}</p>}

      {loading ? <p className="note">{t('common.loading')}</p> : <>
        {wanted && !pr && Number.isFinite(first) && <p className="note" style={{ marginBottom: 12 }}>{t('rep.shortHistory', { date: `\u2068${day(R.isoDay(new Date(first)))}\u2069` })}</p>}
        {shown.includes('summary') && <section className="rk" aria-label={t('rep.m.summary')}>
          {kpis.map(([k, a, b, kind, up]) => { const x = delta(a, b, kind); return (
            <div key={k} className="card"><span>{t(`rep.k.${k}`, { cur })}</span><b className={kind === 'money' && a != null && a < 0 ? 'neg' : ''}>{fmt(a, kind, cur)}</b>
              {p && <small className={x && up != null && x.n ? (x.n > 0 === up ? 'good' : 'bad') : ''}>{x ? <><bdi dir="ltr">{x.text}</bdi> <i>{t('rep.was', { v: fmt(b ?? null, kind, cur) })}</i></> : t('rep.noBefore')}</small>}</div>) })}
        </section>}
        {shown.includes('insights') && <section className="card rin">
          <h2>{t('rep.m.insights')}</h2>
          {notes.length ? <ul>{notes.map((n, i) => <li key={i} className={n.tone}><Icon name={n.icon} size={20} />{n.to === '/reports' ? <span>{n.text}</span> : <Link to={n.to}>{n.text}</Link>}</li>)}</ul> : <p className="note">{t('rep.allGood')}</p>}
        </section>}

        <div className="tabs" role="tablist" aria-label={t('rep.sections')}>{['all', ...GROUPS].map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`rep.g.${k}`)}</button>)}</div>
        <div className="rgridm">
          {mods.map((m) => <Part key={m.id} m={m} res={built.get(m.id)!} f={f} cur={cur} wide={!!wide.get(m.id)} table={prefs.tables.includes(m.id)} onTable={() => flip('tables', m.id)} onHide={() => flip('hidden', m.id)} onCsv={(res) => download(m, res)} />)}
        </div>
        {!mods.length && <div className="card"><p className="note">{t('rep.noModule')}</p><button className="btn ghost sm" onClick={() => setEdit(true)}>{t('rep.customise')}</button></div>}
        {missions.rows.length >= 10_000 && <p className="note">{t('rep.capped')}</p>}
      </>}

      {edit && <Customise prefs={prefs} change={change} onClose={() => setEdit(false)} />}
    </>
  )
}

const LIMIT = 8
function Part({ m, res, f, cur, wide, table, onTable, onHide, onCsv }: { m: Module; res: Result; f: R.Filters; cur: string; wide: boolean; table: boolean; onTable: () => void; onHide: () => void; onCsv: (r: Result) => void }) {
  const { t } = useTranslation()
  const [more, setMore] = useState(false)
  const asTable = table || !res.chart, rows = more ? res.rows : res.rows.slice(0, m.id === 'trend' || m.id === 'cash' || m.id === 'fuel' ? 12 : LIMIT)
  // Un filtre que ce module ne sait pas appliquer est signalé, jamais ignoré en silence
  const off = (['client', 'vehicle', 'driver'] as const).filter((k) => f[k] && !m.by.includes(k))
  const cls = (i: number) => (res.columns[i].kind === 'text' || res.columns[i].kind === 'date' ? undefined : 'num')
  const title = t(`rep.m.${m.id}`)
  return (
    <section className={`card rm${wide ? ' wide' : ''}`}>
      <header><h2><Icon name={m.icon} size={19} />{title}</h2>
        <span>
          {res.chart && res.rows.length > 0 && <button className="ib" aria-pressed={table} title={t(table ? 'rep.seeChart' : 'rep.seeTable')} aria-label={`${t(table ? 'rep.seeChart' : 'rep.seeTable')} : ${title}`} onClick={onTable}><Icon name={table ? 'reports' : 'table'} size={18} /></button>}
          {res.rows.length > 0 && <button className="ib" title={t('rep.csv')} aria-label={`${t('rep.csv')} : ${title}`} onClick={() => onCsv(res)}><Icon name="download" size={18} /></button>}
          <button className="ib" title={t('rep.hide')} aria-label={`${t('rep.hide')} : ${title}`} onClick={onHide}><Icon name="close" size={18} /></button>
        </span></header>
      {(m.now || off.length > 0) && <p className="rtag">{m.now && <span>{t('rep.today')}</span>}{off.length > 0 && <span className="w">{t('rep.notFiltered', { by: off.map((k) => t(`f.${k}`).toLowerCase()).join(', ') })}</span>}</p>}
      {!res.rows.length ? <p className="note">{res.empty ?? t('rep.none')}</p> : asTable ? (
        <div className="rt"><table>
          <thead><tr>{res.columns.map((c, i) => <th key={i} className={cls(i)}>{c.label}</th>)}</tr></thead>
          <tbody>{rows.map((row, k) => <tr key={k}>{row.map((v, i) => { const s = fmt(v, res.columns[i].kind, cur), neg = typeof v === 'number' && v < 0 && res.columns[i].kind !== 'text'; return <td key={i} data-l={i ? res.columns[i].label : undefined} className={[cls(i), neg ? 'neg' : ''].filter(Boolean).join(' ') || undefined}>{i === 0 && res.links?.[k] ? <Link className="lnk" to={res.links[k]!}><bdi>{s}</bdi></Link> : <bdi>{s}</bdi>}</td> })}</tr>)}</tbody>
          {res.total && <tfoot><tr>{res.total.map((v, i) => <td key={i} data-l={i && v != null && v !== '' ? res.columns[i].label : undefined} className={cls(i)}>{v == null || v === '' ? '' : <bdi>{fmt(v, res.columns[i].kind, cur)}</bdi>}</td>)}</tr></tfoot>}
        </table></div>
      ) : res.chart}
      {asTable && res.rows.length > rows.length && <button className="lnk" onClick={() => setMore(true)}>{t('rep.showAll', { n: res.rows.length })}</button>}
      {!asTable && !['trend', 'cash', 'fuel', 'weekday', 'costs', 'ageing', 'status'].includes(m.id) && res.rows.length > (m.id === 'vehicles' || m.id === 'usage' ? 8 : 6) && <button className="lnk" onClick={() => { setMore(true); onTable() }}>{t('rep.showAll', { n: res.rows.length })}</button>}
      {res.note && res.rows.length > 0 && <p className="note rnote">{res.note}</p>}
    </section>
  )
}

function Customise({ prefs, change, onClose }: { prefs: Prefs; change: (p: Partial<Prefs>) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const fixed = ['summary', 'insights'], order = prefs.order.filter((x) => !fixed.includes(x))
  const move = (id: string, by: number) => { const i = order.indexOf(id), l = [...order]; l.splice(i, 1); l.splice(i + by, 0, id); change({ order: [...fixed, ...l] }) }
  const toggle = (id: string) => change({ hidden: prefs.hidden.includes(id) ? prefs.hidden.filter((x) => x !== id) : [...prefs.hidden, id] })
  const only = (g: string) => change({ hidden: MODULES.filter((m) => m.group !== g).map((m) => m.id) })
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg rcu" role="dialog" aria-modal="true" aria-label={t('rep.customise')}>
        <h2>{t('rep.customise')}</h2><p className="note">{t('rep.customiseHelp')}</p>
        <div className="rq"><button className="btn ghost sm" onClick={() => change({ hidden: [] })}>{t('rep.showEvery')}</button>{GROUPS.map((g) => <button key={g} className="btn ghost sm" onClick={() => only(g)}>{t('rep.only', { g: t(`rep.g.${g}`) })}</button>)}</div>
        <ul>
          {[...fixed, ...order].map((id) => { const i = order.indexOf(id), m = MODULES.find((x) => x.id === id), name = t(`rep.m.${id}`); return (
            <li key={id}><label><input type="checkbox" checked={!prefs.hidden.includes(id)} onChange={() => toggle(id)} /><span><b>{name}</b>{m && <small>{t(`rep.g.${m.group}`)}</small>}</span></label>
              {m && <span><button className="ib" disabled={i === 0} aria-label={`${t('rep.up')} : ${name}`} onClick={() => move(id, -1)}><Icon name="up" size={18} /></button><button className="ib" disabled={i === order.length - 1} aria-label={`${t('rep.down')} : ${name}`} onClick={() => move(id, 1)}><Icon name="down" size={18} /></button></span>}</li>) })}
        </ul>
        <div className="row"><button className="btn ghost" onClick={() => change({ hidden: [], order: IDS, tables: [] })}>{t('rep.reset')}</button><button className="btn em" onClick={onClose}>{t('rep.done')}</button></div>
      </div>
    </div>
  )
}
