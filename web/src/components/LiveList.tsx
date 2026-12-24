import { useTranslation } from 'react-i18next'
import type { Driver, Mission, Position, Vehicle } from '../lib/types'
import { ageSeconds, isFresh } from '../lib/useLivePositions'
import Chip from './Chip'

interface Props {
  vehicles: Vehicle[]; drivers: Driver[]; missions: Mission[]; positions: Record<string, Position>
  selected: string | null; onSelect: (id: string) => void
}

export default function LiveList({ vehicles, drivers, missions, positions, selected, onSelect }: Props) {
  const { t, i18n } = useTranslation()
  const ago = (p: Position) => {
    // 0 à 59 s, puis 1 à 59 min, puis 1 à 23 h, au-delà la date et l'heure exactes
    const s = Math.max(0, ageSeconds(p))
    if (s < 60) return t('live.secondsAgo', { count: s })
    if (s < 3600) return t('live.minutesAgo', { count: Math.floor(s / 60) })
    if (s < 86400) return t('live.hoursAgo', { count: Math.floor(s / 3600) })
    const d = new Date(p.recorded_at)
    return t('live.onDate', { date: d.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' }), time: d.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' }) })
  }
  return (
    <div className="lv">
      {vehicles.map((v, i) => {
        const p = positions[v.id]
        const m = missions.find((x) => x.vehicle_id === v.id && (x.status === 'en_route' || x.status === 'paused'))
        const d = drivers.find((x) => x.id === (p?.driver_id ?? m?.driver_id))
        return (
          <button key={v.id} className="lr" aria-pressed={selected === v.id} onClick={() => onSelect(v.id)}>
            <span className="n">{i + 1}</span>
            <strong><bdi dir="ltr">{v.plate}</bdi>{d ? ` · ${d.full_name}` : ''}</strong>
            {p ? (isFresh(p) ? <Chip tone="live">{t('live.online')}</Chip> : <Chip tone="planned">{t('live.stale')}</Chip>) : <span />}
            <small>{m ? `${m.origin} → ${m.destination}` : t(`vstatus.${v.status}`)}</small>
            <span className="m">
              {p ? (
                <>
                  <span>{t('live.speed')} <b dir="ltr">{Math.round(p.speed_kmh ?? 0)} km/h</b></span>
                  <span>{t('live.updated')} <b>{ago(p)}</b></span>
                </>
              ) : (
                <span>{t('live.noPosition')}</span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}
