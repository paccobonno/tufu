import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { useLivePositions } from '../lib/useLivePositions'
import { liveRows } from '../lib/live'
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
  const rows = useMemo(() => liveRows(vehicles, missions, drivers, positions), [vehicles, missions, drivers, positions])
  return (
    <>
      <PageHead title={t('nav.live')} sub={t('live.subtitle')} />
      <div className="g2 live">
        <LiveMap rows={rows} selected={sel} onSelect={setSel} height={720} />
        <LiveList rows={rows} selected={sel} onSelect={setSel} />
      </div>
    </>
  )
}
