import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native-web'
import App from '@driver/App'
import { onOffice, type OfficeEvent } from './office'

const ROLES = ['owner', 'operator', 'driver']
const STEPS = ['mission_started', 'mission_doc', 'mission_delivered'] as const

/** Démonstration publique de l'app chauffeur : la vraie app (mobile/), dans un téléphone, avec des données fictives. */
export default function Page() {
  const { t, i18n } = useTranslation()
  const [events, setEvents] = useState<OfficeEvent[]>([])
  const dir = i18n.language === 'ar' ? 'rtl' : 'ltr'
  useEffect(() => { document.documentElement.lang = i18n.language; document.documentElement.dir = dir }, [i18n.language, dir])
  useEffect(() => onOffice((e) => setEvents((p) => [e, ...p])), [])
  const pick = (r: string) => { if (r === 'driver') return; try { localStorage.setItem('demo-role', r) } catch { /* ignore */ } location.href = '/demo/' }
  const done = (k: string) => events.some((e) => e.kind === k)
  const time = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="dd">
      <div className="dd-bar">
        <b>{t('demo.title')}</b><span>{t('demo.text')}</span>
        <div>
          <select aria-label={t('demo.role')} value="driver" onChange={(e) => pick(e.target.value)}>{ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}</select>
          <a className="dd-go" href="/login?signup=1">{t('lp.start')}</a>
          <a className="dd-quit" href="/accueil">{t('demo.quit')}</a>
        </div>
      </div>
      <main className="dd-main">
        <section className="dd-side">
          <h1>{t('demo.drvTitle')}</h1>
          <p>{t('demo.drvText')}</p>
          <ol>
            {STEPS.map((k, i) => (
              <li key={k} className={done(k) ? 'done' : ''}>
                <i aria-hidden="true">{done(k) ? <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg> : i + 1}</i>
                {t(`demo.drv${i + 1}`)}
              </li>
            ))}
          </ol>
          <h2>{t('demo.office')}</h2>
          <ul className="dd-feed" aria-live="polite">
            {!events.length && <li className="none">{t('demo.officeNone')}</li>}
            {events.slice(0, 4).map((e) => <li key={e.id}><span>{t(`nt.${e.kind}`, { ref: `\u2068${e.ref}\u2069`, from: `\u2068${e.from}\u2069`, to: `\u2068${e.to}\u2069` })}</span><time>{time(e.at)}</time></li>)}
          </ul>
          <small>{t('demo.drvSim')}</small>
        </section>
        <div className="dd-phone">
          <div className="dd-status" aria-hidden="true"><span>{time(new Date())}</span><svg viewBox="0 0 46 14" width="46" height="14" fill="currentColor"><path d="M0 14 14 0v14z" /><rect x="20" y="2.5" width="22" height="10" rx="3" /><rect x="43" y="5.5" width="2.5" height="4" rx="1" /></svg></div>
          <div className="dd-screen" id="screen"><View dir={dir} style={{ flex: 1, minHeight: 0 }}><App /></View></div>
        </div>
      </main>
    </div>
  )
}
