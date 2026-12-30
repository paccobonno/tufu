import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { day, daysUntil, money } from '../lib/i18n'
import { useSettings } from '../lib/settings'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { VEHICLE_FIELDS } from '../lib/entities'
import type { Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'
import { PAPERS } from '../lib/entities'

export function useDocChip() {
  const { t } = useTranslation()
  const alertDays = useSettings().settings?.alert_days ?? 30
  return (d: string | null) => {
    const n = daysUntil(d)
    if (n == null) return '—'
    if (n < 0) return <Chip tone="bad">{t('fleet.expired')}</Chip>
    if (n <= alertDays) return <Chip tone="warn">{day(d)} · {n ? t('fleet.inDays', { count: n }) : t('fleet.today')}</Chip>
    return <Chip tone="ok">{day(d)}</Chip>
  }
}

export default function Fleet() {
  const { t } = useTranslation()
  const { rows, reload } = useTable<Vehicle>('vehicles', '*', 'plate')
  const { pending, reloadPending } = usePending('vehicles')
  const [form, setForm] = useState<Partial<Vehicle> | null>(null)
  const doc = useDocChip()
  const list = usePaged(rows, (v) => [v.plate, v.model, t(`kind.${v.kind}`), t(`vstatus.${v.status}`)], '',
    { of: (v) => v.status, keys: ['available', 'on_trip', 'maintenance'], label: (k) => t(`vstatus.${k}`) })
  const changed = () => { reload(); reloadPending() }
  return (
    <>
      <PageHead title={t('nav.fleet')}>
        <button className="btn em" onClick={() => setForm({ kind: 'truck', status: 'available', odometer_km: 0 })}><Icon name="plus" size={18} /> {t('fleet.new')}</button>
      </PageHead>
      {list.tools}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.plate')}</th><th>{t('f.model')}</th><th className="num">{t('f.odometer')}</th><th>{t('fleet.papers')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {list.view.map((v) => (
              <tr key={v.id}>
                <td data-l={t('f.plate')}><Link to={`/fleet/${v.id}`} className="lnk"><b><bdi dir="ltr">{v.plate}</bdi></b></Link></td><td data-l={t('f.model')}>{v.model}</td>
                <td data-l={t('f.odometer')} className="num">{money(v.odometer_km)} km</td>
                <td data-l={t('fleet.papers')}><div className="papers">{PAPERS.map(([k, l]) => <div key={k}><span>{t(l)}</span>{v[k] ? doc(v[k] ?? null) : <span className="note">—</span>}</div>)}</div></td>
                <td data-l={t('f.status')}><Chip tone={v.status === 'on_trip' ? 'en_route' : v.status === 'maintenance' ? 'warn' : 'ok'}>{t(`vstatus.${v.status}`)}</Chip></td>
                <td><RowActions table="vehicles" id={v.id} label={v.plate} pending={pending} onEdit={() => setForm(v)} onChanged={changed} /></td>
              </tr>
            ))}
            {!list.view.length && <tr><td colSpan={7}>{list.none}</td></tr>}
          </tbody>
        </table>
      </div>
      {list.pager}
      {form && <EntityForm table="vehicles" fields={VEHICLE_FIELDS} initial={form as Record<string, unknown>} title={form.id ? t('crud.edit') : t('fleet.new')} onClose={() => setForm(null)} onSaved={changed} />}
    </>
  )
}
