import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { useLivePositions, isFresh } from '../lib/useLivePositions'
import { useProfile } from '../lib/session'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { DRIVER_FIELDS, DRIVER_PAPERS } from '../lib/entities'
import { useDocChip } from './Fleet'
import type { Driver, Vehicle } from '../lib/types'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import InviteDialog from '../components/InviteDialog'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'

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
  const doc = useDocChip()
  const plate = (d: Driver) => vehicles.find((v) => v.id === d.default_vehicle_id)?.plate
  const list = usePaged(rows, (d) => [d.full_name, d.phone, d.cin, d.pro_card_number, d.license_category, plate(d)], '',
    { of: (d) => (liveDrivers.has(d.id) ? 'online' : 'offline'), keys: ['online', 'offline'], label: (k) => t(`live.${k}`) })
  return (
    <>
      <PageHead title={t('nav.drivers')} sub={t('drv.sub')}>
        <button className="btn em" onClick={() => setForm({})}><Icon name="plus" size={18} /> {t('drv.new')}</button>
      </PageHead>
      {list.tools}
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.driver')}</th><th>{t('f.phone')}</th><th>{t('fleet.papers')}</th><th>{t('f.vehicle')}</th><th>{t('drv.app')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {list.view.map((d) => (
              <tr key={d.id}>
                <td data-l={t('f.driver')}><b>{d.full_name}</b></td><td data-l={t('f.phone')} dir="ltr">{d.phone ?? '—'}</td>
                <td data-l={t('fleet.papers')}><div className="papers">{DRIVER_PAPERS.map(([k, no, l]) => <div key={k}><span>{t(l)}{no && d[no] ? <> <bdi dir="ltr">{d[no]}</bdi></> : null}</span>{d[k] ? doc(d[k] ?? null) : <span className="note">—</span>}</div>)}</div></td>
                <td data-l={t('f.vehicle')}><bdi dir="ltr">{plate(d) ?? '—'}</bdi></td>
                <td data-l={t('drv.app')}>
                  {d.user_id ? <Chip tone="ok">{t('drv.hasAccount')}</Chip>
                    : owner ? <button className="btn ghost sm" onClick={() => setInvite(d)}><Icon name="drivers" size={16} /> {t('drv.giveAccess')}</button>
                    : <span className="note">{t('drv.noAccount')}</span>}
                </td>
                <td data-l={t('f.status')}>{liveDrivers.has(d.id) ? <Chip tone="live">{t('live.online')}</Chip> : '—'}</td>
                <td><RowActions table="drivers" id={d.id} label={d.full_name} pending={pending} onEdit={() => setForm(d as unknown as Record<string, unknown>)} onChanged={() => { reload(); reloadPending() }} /></td>
              </tr>
            ))}
            {!list.view.length && <tr><td colSpan={7}>{list.none}</td></tr>}
          </tbody>
        </table>
      </div>
      {list.pager}
      {form && <EntityForm table="drivers" fields={DRIVER_FIELDS} initial={form} title={form.id ? t('crud.edit') : t('drv.new')} onClose={() => setForm(null)} onSaved={reload} />}
      {invite && <InviteDialog role="driver" fullName={invite.full_name} driverId={invite.id} onClose={() => setInvite(null)} onDone={reload} />}
    </>
  )
}
