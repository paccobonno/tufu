import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { day, daysUntil, money } from '../lib/i18n'
import type { Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import { useSettings } from '../lib/settings'
import PageHead from '../components/PageHead'

export default function Fleet() {
  const { t } = useTranslation()
  const { rows } = useTable<Vehicle>('vehicles', '*', 'plate')
  const alertDays = useSettings().settings?.alert_days ?? 30
  const doc = (d: string | null) => {
    const n = daysUntil(d)
    if (n == null) return '—'
    if (n < 0) return <Chip tone="bad">{t('fleet.expired')}</Chip>
    if (n <= alertDays) return <Chip tone="warn">{day(d)} · {t('fleet.inDays', { count: n })}</Chip>
    return <Chip tone="ok">{day(d)}</Chip>
  }
  return (
    <>
      <PageHead title={t('nav.fleet')} />
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.plate')}</th><th>{t('f.model')}</th><th className="num">{t('f.odometer')}</th><th>{t('f.insurance')}</th><th>{t('f.inspection')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id}>
                <td data-l={t('f.plate')}><b><bdi dir="ltr">{v.plate}</bdi></b></td><td data-l={t('f.model')}>{v.model}</td>
                <td data-l={t('f.odometer')} className="num">{money(v.odometer_km)} km</td>
                <td data-l={t('f.insurance')}>{doc(v.insurance_until)}</td><td data-l={t('f.inspection')}>{doc(v.inspection_until)}</td>
                <td data-l={t('f.status')}><Chip tone={v.status === 'on_trip' ? 'en_route' : v.status === 'maintenance' ? 'warn' : 'ok'}>{t(`vstatus.${v.status}`)}</Chip></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
