import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGS, money } from '../lib/i18n'
import Icon from '../components/Icon'
import { LogoMark } from '../components/Logo'
import { CITIES, mountRelief, type Relief } from './relief'
import { anonRpc } from './api'

const KM = [0, 250, 340, 580, 830]
type Role = 'owner' | 'operator' | 'driver'
/** Rubriques réellement ouvertes à chaque accès (mêmes règles que le menu de l'application). */
const SECTIONS: [string, Role[]][] = [
  ['dashboard', ['owner', 'operator']], ['live', ['owner', 'operator']], ['missions', ['owner', 'operator']], ['orders', ['owner', 'operator']], ['clients', ['owner', 'operator']],
  ['fleet', ['owner', 'operator']], ['drivers', ['owner', 'operator']], ['fuel', ['owner', 'operator']], ['subcontracting', ['owner', 'operator']], ['market', ['owner', 'operator']],
  ['billing', ['owner']], ['reports', ['owner']], ['settings', ['owner']],
]
const DRIVER = ['trip', 'gps', 'sign', 'photos', 'alerts'] as const
const DRIVER_ICON = { trip: 'missions', gps: 'live', sign: 'edit', photos: 'docs', alerts: 'bell' } as const
interface Plan { id: string; name: string; price_mad: number; vehicle_limit: number | null; user_limit: number | null; features: string[] }

function Slip({ title, rows, foot }: { title: string; rows: [string, ReactNode][]; foot?: ReactNode }) {
  return (
    <div className="lp-slip">
      <strong>{title}</strong>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {foot}
    </div>
  )
}

export default function Landing() {
  const { t, i18n } = useTranslation()
  const canvas = useRef<HTMLCanvasElement>(null)
  const trip = useRef<HTMLDivElement>(null)
  const [role, setRole] = useState<Role>('owner')
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [legal, setLegal] = useState(false)
  const [menu, setMenu] = useState(false)
  const tr = useRef(t); tr.current = t

  // Le défilement conduit le camion : 0 = accueil, 1 à 5 = les cinq villes
  useEffect(() => {
    let r: Relief | null = null
    try { r = mountRelief(canvas.current!, () => CITIES.map((c) => tr.current(`lp.city.${c.key}`)), () => document.documentElement.dir === 'rtl') } catch { return } // sans canvas, la page reste lisible
    const onScroll = () => {
      const stops = trip.current?.querySelectorAll<HTMLElement>('.lp-stop')
      if (!stops?.length) return
      const mid = innerHeight * 0.55, at = [0, ...Array.from(stops, (s) => { const b = s.getBoundingClientRect(); return b.top + b.height / 2 + scrollY - mid })]
      let i = 0
      while (i < at.length - 1 && scrollY >= at[i + 1]) i++
      r!.setProgress(i >= at.length - 1 ? at.length - 1 : i + Math.max(0, (scrollY - at[i]) / (at[i + 1] - at[i])))
    }
    onScroll()
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll)
    return () => { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); r?.destroy() }
  }, [])
  useEffect(() => {
    const load = () => { if (!document.hidden) anonRpc<Plan[]>('public_plans').then((d) => setPlans(d?.length ? d : null)).catch(() => setPlans((p) => p)) }
    load(); document.addEventListener('visibilitychange', load)
    return () => document.removeEventListener('visibilitychange', load)
  }, [])
  useEffect(() => { anonRpc('public_legal').then((d) => setLegal(!!d)).catch(() => {}) }, [])
  useEffect(() => { document.title = `TUFU, ${t('lp.metaTitle')}` }, [t, i18n.language])

  const links: [string, string][] = [['#trajet', 'lp.navTrip'], ['#acces', 'lp.navRoles'], ...(plans ? [['#offres', 'lp.navPlans'] as [string, string]] : []), ['/demo/', 'lp.navDemo']]
  const stop = (i: number, slip: ReactNode) => (
    <section className="lp-stop" key={i} aria-labelledby={`st${i}`}>
      <div className="lp-panel">
        <p className="lp-km"><b><bdi dir="ltr">{KM[i]} km</bdi></b>{t(`lp.city.${CITIES[i].key}`)}</p>
        <h3 id={`st${i}`}>{t(`lp.s${i}.title`)}</h3>
        <p>{t(`lp.s${i}.text`)}</p>
        {slip}
      </div>
    </section>
  )

  return (
    <div className="lp">
      <header className="lp-top">
        <a className="lp-logo" href="#haut" aria-label="TUFU"><LogoMark /><span>TUFU</span></a>
        <nav className={menu ? 'open' : ''} aria-label={t('common.menu')}>
          {links.map(([h, k]) => <a key={h} href={h} onClick={() => setMenu(false)}>{t(k)}</a>)}
          <a className="lp-only" href="/login">{t('auth.submit')}</a>
        </nav>
        <select aria-label={t('common.language')} value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>{LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select>
        <a className="lp-in" href="/login">{t('auth.submit')}</a>
        <button className="lp-ham" aria-label={t('common.menu')} aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="menu" /></button>
      </header>

      <div className="lp-night" id="haut">
        <canvas ref={canvas} className="lp-map" role="img" aria-label={t('lp.mapAlt')} />
        <section className="lp-hero">
          <div>
            <h1>{t('lp.h1')}</h1>
            <p>{t('lp.lead')}</p>
            <div className="lp-cta"><a className="lp-btn" href="/login?signup=1">{t('lp.start')}</a><a className="lp-btn alt" href="/demo/">{t('lp.seeDemo')}</a></div>
            <small>{t('lp.trialNote')}</small>
          </div>
        </section>

        <div className="lp-trip" id="trajet" ref={trip}>
          <h2 className="lp-lead2">{t('lp.tripTitle')}</h2>
          {stop(0, <Slip title={t('lp.s0.slip')} rows={[[t('co.refShort'), <bdi dir="ltr">BC-7741</bdi>], [t('f.cargo'), t('lp.s0.cargo')], [t('co.price'), <bdi dir="ltr">{money(9800)} DH</bdi>]]} />)}
          {stop(1, <Slip title={t('lp.s1.slip')} rows={[[t('f.vehicle'), <bdi dir="ltr">12345-A-6</bdi>], [t('f.driver'), t('lp.s1.driver')], [t('f.status'), t('status.planned')]]} />)}
          {stop(2, <Slip title={t('lp.s2.slip')} rows={[[t('lp.s2.speed'), <bdi dir="ltr">78 km/h</bdi>], [t('lp.s2.left'), <bdi dir="ltr">490 km</bdi>], [t('lp.s2.eta'), <bdi dir="ltr">16:40</bdi>]]} foot={<div className="lp-prog" aria-hidden="true"><i /></div>} />)}
          {stop(3, <Slip title={t('lp.s3.slip')} rows={[[t('f.consumption'), <span className="lp-warn"><bdi dir="ltr">36,4</bdi> {t('lp.s3.norm')}</span>], [t('f.inspection'), <span className="lp-warn">{t('lp.s3.days')}</span>], [t('f.insurance'), t('lp.s3.ok')]]} />)}
          {stop(4, <Slip title={t('lp.s4.slip')} rows={[[t('f.status'), t('status.delivered')], [t('f.ht'), <bdi dir="ltr">{money(9800)} DH</bdi>], [t('f.ttc'), <bdi dir="ltr">{money(10780)} DH</bdi>]]} foot={<svg className="lp-sig" viewBox="0 0 200 50" aria-label={t('docs.signature')}><path d="M8 36c14-30 24-30 20-6s10 8 20-6 12 14 22 4 10-26 18-14-6 24 8 18 22-20 34-14 14 14 30 4 18-6 32-8" /></svg>} />)}
          <p className="lp-ex">{t('lp.example')}</p>
        </div>
      </div>

      <main className="lp-day">
        <section className="lp-roles" id="acces">
          <h2>{t('lp.rolesTitle')}</h2>
          <div className="lp-tabs" role="tablist" aria-label={t('lp.navRoles')}>
            {(['owner', 'operator', 'driver'] as Role[]).map((r) => <button key={r} role="tab" id={`r-${r}`} aria-controls="r-panel" aria-selected={role === r} onClick={() => setRole(r)}><Icon name={r === 'driver' ? 'drivers' : r} />{t(`role.${r}`)}</button>)}
          </div>
          <div className="lp-rp" role="tabpanel" id="r-panel" aria-labelledby={`r-${role}`}>
            <p>{t(`lp.role.${role}`)}</p>
            {role === 'driver'
              ? <><ul className="lp-acc drv">{DRIVER.map((k) => <li key={k} className="on"><Icon name={DRIVER_ICON[k]} />{t(`lp.drv.${k}`)}</li>)}</ul><a className="lp-btn" href="/demo/chauffeur/">{t('lp.openDriver')}</a></>
              : <ul className="lp-acc">{SECTIONS.map(([k, who]) => { const on = who.includes(role); return <li key={k} className={on ? 'on' : ''}><Icon name={on ? k : 'lock'} />{t(`nav.${k}`)}{!on && <span className="lp-sr"> ({t('lp.noAccess')})</span>}</li> })}</ul>}
          </div>
        </section>

        <section className="lp-back">
          <div className="lp-lane" aria-hidden="true"><i /><i /></div>
          <div><h2>{t('lp.fretTitle')}</h2><p>{t('lp.fretText')}</p></div>
        </section>

        {plans && <section className="lp-plans" id="offres">
          <h2>{t('lp.plansTitle')}</h2><p>{t('lp.plansText')}</p>
          <div className="lp-pt" style={{ '--n': plans.length } as CSSProperties}>
            {plans.map((p) => (
              <article key={p.id}>
                <h3>{p.name}</h3>
                <p className="lp-price"><bdi dir="ltr">{money(p.price_mad)} DH</bdi><span>/ {t('subs.month')}</span></p>
                <ul>
                  <li>{p.vehicle_limit ? t('lp.upVehicles', { n: p.vehicle_limit }) : t('lp.allVehicles')}</li>
                  <li>{p.vehicle_limit ? t('lp.upDrivers', { n: p.vehicle_limit }) : t('lp.allDrivers')}</li>
                  <li>{p.user_limit ? t('lp.upUsers', { n: p.user_limit }) : t('lp.allUsers')}</li>
                  {['live', 'fleet', 'fuel', 'billing', 'market', 'optim'].filter((f) => p.features.includes(f)).map((f) => <li key={f}>{t(`nav.${f}`)}</li>)}
                </ul>
                <a className="lp-btn" href="/login?signup=1">{t('lp.start')}</a>
              </article>
            ))}
          </div>
        </section>}

        <Demo legal={legal} />
      </main>
      <footer className="lp-foot"><span className="lp-logo"><LogoMark /><span>TUFU</span></span><p>{t('lp.foot')}</p><nav>{links.map(([h, k]) => <a key={h} href={h}>{t(k)}</a>)}{legal && <><a href="/mentions-legales">{t('legal.legal')}</a><a href="/confidentialite">{t('legal.privacy')}</a></>}<a href="/login">{t('auth.submit')}</a></nav></footer>
    </div>
  )
}

function Demo({ legal }: { legal: boolean }) {
  const { t, i18n } = useTranslation()
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle')
  const [err, setErr] = useState('')
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (f.get('site')) { setState('sent'); return } // champ invisible : rempli seulement par les robots
    setState('busy'); setErr('')
    try {
      await anonRpc('request_demo', { p_company: f.get('company'), p_name: f.get('name'), p_email: f.get('email'), p_phone: f.get('phone') || null, p_fleet: Number(f.get('fleet')) || null, p_lang: i18n.language })
      setState('sent')
    } catch (x) {
      const m = String((x as Error).message)
      setErr(t(/rate_limited/.test(m) ? 'err.rate_limited' : /invalid_input/.test(m) ? 'err.invalid_input' : 'err.network')); setState('idle')
    }
  }
  return (
    <section className="lp-demo" id="demo">
      <div><h2>{t('lp.tryTitle')}</h2><p>{t('lp.tryText')}</p><div className="lp-two"><a className="lp-btn" href="/demo/">{t('lp.openDemo')}</a><a className="lp-btn alt" href="/demo/chauffeur/">{t('lp.openDriver')}</a></div></div>
      <div><h3>{t('lp.demoTitle')}</h3><p>{t('lp.demoText')}</p>
      {state === 'sent' ? <p className="lp-ok" role="status"><Icon name="check" />{t('lp.demoSent')}</p> : (
        <form onSubmit={submit}>
          <label>{t('onb.company')}<input name="company" required minLength={2} maxLength={120} autoComplete="organization" /></label>
          <label>{t('team.name')}<input name="name" required minLength={2} maxLength={120} autoComplete="name" /></label>
          <label>{t('s.email')}<input name="email" type="email" required maxLength={120} dir="ltr" autoComplete="email" /></label>
          <label>{t('lp.phone')}<input name="phone" type="tel" maxLength={40} dir="ltr" autoComplete="tel" /></label>
          <label>{t('lp.fleet')}<input name="fleet" type="number" min={1} max={100000} inputMode="numeric" /></label>
          <label className="lp-hp" aria-hidden="true">Site<input name="site" tabIndex={-1} autoComplete="off" /></label>
          {err && <p className="lp-err" role="alert">{err}</p>}
          <button className="lp-btn alt" disabled={state === 'busy'}>{t('lp.askDemo')}</button>
          <small>{t('lp.privacy')}{legal && <> <a href="/confidentialite">{t('legal.privacy')}</a></>}</small>
        </form>
      )}</div>
    </section>
  )
}
