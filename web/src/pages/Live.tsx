import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { useLivePositions } from '../lib/useLivePositions'
import type { Driver, Mission, Vehicle } from '../lib/types'
import LiveMap from '../components/LiveMap'
import LiveList from '../components/LiveList'
import PageHead from '../components/PageHead'

export default function Live() {
  const { t } = useTranslation()
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const drivers = useTable<Driver>('drivers', '*', 'full_name').rows
  const missions = useTable<Mission>('missions', '*', 'planned_at').rows
  const positions = useLivePositions()
  const [sel, setSel] = useState<string | null>(null)
  return (
    <>
      <PageHead title={t('nav.live')} sub={t('live.subtitle')} />
      <div className="g2">
        <LiveMap vehicles={vehicles} positions={positions} missions={missions} selected={sel} onSelect={setSel} height={680} />
        <LiveList vehicles={vehicles} drivers={drivers} missions={missions} positions={positions} selected={sel} onSelect={setSel} />
      </div>
    </>
  )
}
