import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { useLivePositions, isFresh } from '../lib/useLivePositions'
import type { Driver, Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import PageHead from '../components/PageHead'

export default function Drivers() {
  const { t } = useTranslation()
  const { rows } = useTable<Driver>('drivers', '*', 'full_name')
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const positions = useLivePositions()
  const liveDrivers = new Set(Object.values(positions).filter(isFresh).map((p) => p.driver_id))
  return (
    <>
      <PageHead title={t('nav.drivers')} />
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.driver')}</th><th>{t('f.phone')}</th><th>{t('f.license')}</th><th>{t('f.vehicle')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id}>
                <td data-l={t('f.driver')}><b>{d.full_name}</b></td><td data-l={t('f.phone')} dir="ltr">{d.phone}</td><td data-l={t('f.license')}>{d.license_category}</td>
                <td data-l={t('f.vehicle')}><bdi dir="ltr">{vehicles.find((v) => v.id === d.default_vehicle_id)?.plate ?? '—'}</bdi></td>
                <td data-l={t('f.status')}>{liveDrivers.has(d.id) ? <Chip tone="live">{t('live.online')}</Chip> : '—'}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
