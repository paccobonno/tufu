import { useTranslation } from 'react-i18next'
import type { Driver, Mission, Position, Vehicle } from '../lib/types'
import { ageSeconds, isFresh } from '../lib/useLivePositions'
import Chip from './Chip'

interface Props {
  vehicles: Vehicle[]; drivers: Driver[]; missions: Mission[]; positions: Record<string, Position>
  selected: string | null; onSelect: (id: string) => void
}

export default function LiveList({ vehicles, drivers, missions, positions, selected, onSelect }: Props) {
  const { t } = useTranslation()
  const ago = (p: Position) => {
    const s = ageSeconds(p)
    return s < 90 ? t('live.secondsAgo', { count: s }) : t('live.minutesAgo', { count: Math.round(s / 60) })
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
