import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { dateLocale } from '../lib/i18n'
import type { Position } from '../lib/types'
import { duration, type LiveRow } from '../lib/live'
import { ageSeconds } from '../lib/useLivePositions'
import Chip from './Chip'
import Icon from './Icon'

interface Props { rows: LiveRow[]; selected: string | null; onSelect: (id: string) => void }

/** Liste des véhicules à côté de la carte : mission, état, avancement et arrivée estimée. */
export default function LiveList({ rows, selected, onSelect }: Props) {
  const { t, i18n } = useTranslation()
  const ago = (p: Position) => {
    // 0 à 59 s, puis 1 à 59 min, puis 1 à 23 h, au-delà la date et l'heure exactes
    const s = Math.max(0, ageSeconds(p))
    if (s < 60) return t('live.secondsAgo', { count: s })
    if (s < 3600) return t('live.minutesAgo', { count: Math.floor(s / 60) })
    if (s < 86400) return t('live.hoursAgo', { count: Math.floor(s / 3600) })
    const d = new Date(p.recorded_at)
    return t('live.onDate', { date: d.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' }), time: d.toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' }) })
  }
  return (
    <section className="card lvc">
      <div className="ch"><h2><i className="gdot" />{t('dash.fleetLive')}<span className="cnt">{rows.length}</span></h2><Link to="/missions">{t('dash.seeAll')}<Icon name="arrow" size={16} /></Link></div>
      <div className="lv">
        {rows.map(({ v, p, m, d, state, progress, eta }, i) => (
          <button key={v.id} className="lr" aria-pressed={selected === v.id} onClick={() => onSelect(v.id)}>
            <span className={`n ${state}`}>{i + 1}</span>
            <span className="lt">
              <strong><bdi dir="ltr">{v.plate}</bdi>{d && m ? ` • ${d.full_name}` : ''}</strong>
              <small>{m ? `${m.origin} → ${m.destination}` : t(`vstatus.${v.status}`)}</small>
            </span>
            <span className="ls">
              {m ? <Chip tone={m.status}>{t(`status.${m.status}`)}</Chip> : <Chip tone={v.status === 'maintenance' ? 'warn' : 'ok'}>{t(`vstatus.${v.status}`)}</Chip>}
              {progress != null && <span className="prog" role="img" aria-label={`${Math.round(progress * 100)} %`}><i style={{ width: `${Math.round(progress * 100)}%` }} /></span>}
              <small>{p ? <>{state === 'live' && <><b dir="ltr">{Math.round(p.speed_kmh ?? 0)} km/h</b> • </>}{eta != null ? <>{t('dash.eta')} <b dir="ltr">≈ {duration(eta)}</b></> : ago(p)}</> : t('live.noPosition')}</small>
            </span>
            <span className="loc"><Icon name="locate" size={17} /></span>
          </button>
        ))}
        {!rows.length && <p className="nempty">{t('common.empty')}</p>}
      </div>
    </section>
  )
}
