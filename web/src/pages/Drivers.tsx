import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { useLivePositions, isFresh } from '../lib/useLivePositions'
import { useProfile } from '../lib/session'
import { day } from '../lib/i18n'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import type { FieldDef } from '../lib/crud'
import type { Driver, Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import InviteDialog from '../components/InviteDialog'
import PageHead from '../components/PageHead'

const FIELDS: FieldDef[] = [
  { key: 'full_name', type: 'text', label: 'f.driver', required: true, wide: true },
  { key: 'phone', type: 'text', label: 'f.phone' },
  { key: 'license_category', type: 'text', label: 'f.license' },
  { key: 'license_until', type: 'date', label: 'f.licenseUntil' },
  { key: 'default_vehicle_id', type: 'vehicle', label: 'f.vehicle' },
]

export default function Drivers() {
  const { t } = useTranslation()
  const me = useProfile()
  const { rows, reload } = useTable<Driver>('drivers', '*', 'full_name')
  const vehicles = useTable<Vehicle>('vehicles', '*', 'plate').rows
  const positions = useLivePositions()
  const { pending, reloadPending } = usePending('drivers')
  const [form, setForm] = useState<Record<string, unknown> | null>(null)
  const [invite, setInvite] = useState<Driver | null>(null)
  const liveDrivers = new Set(Object.values(positions).filter(isFresh).map((p) => p.driver_id))
  const owner = me.role === 'owner'
  return (
    <>
      <PageHead title={t('nav.drivers')} sub={t('drv.sub')}>
        <button className="btn em" onClick={() => setForm({})}><Icon name="plus" size={18} /> {t('drv.new')}</button>
      </PageHead>
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.driver')}</th><th>{t('f.phone')}</th><th>{t('f.license')}</th><th>{t('f.vehicle')}</th><th>{t('drv.app')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id}>
                <td data-l={t('f.driver')}><b>{d.full_name}</b></td><td data-l={t('f.phone')} dir="ltr">{d.phone ?? '—'}</td>
                <td data-l={t('f.license')}>{d.license_category ?? '—'}{d.license_until ? ` · ${day(d.license_until)}` : ''}</td>
                <td data-l={t('f.vehicle')}><bdi dir="ltr">{vehicles.find((v) => v.id === d.default_vehicle_id)?.plate ?? '—'}</bdi></td>
                <td data-l={t('drv.app')}>
                  {d.user_id ? <Chip tone="ok">{t('drv.hasAccount')}</Chip>
                    : owner ? <button className="btn ghost sm" onClick={() => setInvite(d)}><Icon name="drivers" size={16} /> {t('drv.giveAccess')}</button>
                    : <span className="note">{t('drv.noAccount')}</span>}
                </td>
                <td data-l={t('f.status')}>{liveDrivers.has(d.id) ? <Chip tone="live">{t('live.online')}</Chip> : '—'}</td>
                <td><RowActions table="drivers" id={d.id} label={d.full_name} pending={pending} onEdit={() => setForm(d as unknown as Record<string, unknown>)} onChanged={() => { reload(); reloadPending() }} /></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
      {form && <EntityForm table="drivers" fields={FIELDS} initial={form} title={form.id ? t('crud.edit') : t('drv.new')} onClose={() => setForm(null)} onSaved={reload} />}
      {invite && <InviteDialog role="driver" fullName={invite.full_name} driverId={invite.id} onClose={() => setInvite(null)} onDone={reload} />}
    </>
  )
}
