import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { money } from '../lib/i18n'
import { EntityForm, RowActions, usePending } from '../lib/crud'
import { ORDER_FIELDS, SUBCONTRACTOR_FIELDS } from '../lib/entities'
import type { Subcontractor2, TransportOrder } from '../lib/types'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'

export default function Subcontracting() {
  const { t } = useTranslation()
  const orders = useTable<TransportOrder>('transport_orders', '*', 'created_at')
  const subs = useTable<Subcontractor2>('subcontractors', '*', 'name')
  const op = usePending('transport_orders'), sp = usePending('subcontractors')
  const [oForm, setOForm] = useState<Record<string, unknown> | null>(null)
  const [sForm, setSForm] = useState<Record<string, unknown> | null>(null)
  const subName = (id: string | null) => subs.rows.find((s) => s.id === id)?.name ?? '—'
  const ol = usePaged(orders.rows, (o) => [o.ref, subName(o.subcontractor_id), o.origin, o.destination, t(`ot.${o.status}`)], '', { of: (o) => o.status, keys: ['to_pay', 'paid'], label: (k) => t(`ot.${k}`) }), sl = usePaged(subs.rows, (s) => [s.name, s.phone, s.ice, s.if_number])
  return (
    <>
      <PageHead title={t('nav.subcontracting')} />
      <div className="card scroll">
        <h2 className="hrow">{t('sub.orders')}
          <button className="btn em sm" onClick={() => setOForm({ ref: `OT-${Date.now().toString().slice(-6)}`, status: 'to_pay' })}><Icon name="plus" size={18} /> {t('sub.newOrder')}</button>
        </h2>
        {ol.tools}
        <table className="stack">
          <thead><tr><th>{t('f.ref')}</th><th>{t('f.subcontractor')}</th><th>{t('f.origin')}</th><th>{t('f.destination')}</th><th className="num">{t('f.amount')}</th><th>{t('f.status')}</th><th /></tr></thead>
          <tbody>
            {ol.view.map((o) => (
              <tr key={o.id}>
                <td data-l={t('f.ref')}><b>{o.ref}</b></td><td data-l={t('f.subcontractor')}>{subName(o.subcontractor_id)}</td>
                <td data-l={t('f.origin')}>{o.origin}</td><td data-l={t('f.destination')}>{o.destination}</td>
                <td data-l={t('f.amount')} className="num">{money(o.amount)}</td>
                <td data-l={t('f.status')}><Chip tone={o.status === 'paid' ? 'ok' : 'warn'}>{t(`ot.${o.status}`)}</Chip></td>
                <td><RowActions table="transport_orders" id={o.id} label={o.ref} pending={op.pending} onEdit={() => setOForm(o as unknown as Record<string, unknown>)} onChanged={() => { orders.reload(); op.reloadPending() }} /></td>
              </tr>
            ))}
            {!ol.view.length && <tr><td colSpan={7}>{ol.none}</td></tr>}
          </tbody>
        </table>
        {ol.pager}
      </div>
      <div className="card scroll" style={{ marginTop: 16 }}>
        <h2 className="hrow">{t('sub.list')}
          <button className="btn em sm" onClick={() => setSForm({})}><Icon name="plus" size={18} /> {t('sub.newSub')}</button>
        </h2>
        {sl.tools}
        <table className="stack">
          <thead><tr><th>{t('f.subcontractor')}</th><th>{t('f.phone')}</th><th>ICE</th><th>IF</th><th className="num">{t('sub.orders')}</th><th /></tr></thead>
          <tbody>
            {sl.view.map((s) => (
              <tr key={s.id}>
                <td data-l={t('f.subcontractor')}><b>{s.name}</b></td><td data-l={t('f.phone')} dir="ltr">{s.phone ?? '—'}</td><td data-l="ICE" dir="ltr">{s.ice ?? '—'}</td><td data-l="IF" dir="ltr">{s.if_number ?? '—'}</td>
                <td data-l={t('sub.orders')} className="num">{orders.rows.filter((o) => o.subcontractor_id === s.id).length}</td>
                <td><RowActions table="subcontractors" id={s.id} label={s.name} pending={sp.pending} onEdit={() => setSForm(s as unknown as Record<string, unknown>)} onChanged={() => { subs.reload(); sp.reloadPending() }} /></td>
              </tr>
            ))}
            {!sl.view.length && <tr><td colSpan={6}>{sl.none}</td></tr>}
          </tbody>
        </table>
        {sl.pager}
      </div>
      {oForm && <EntityForm table="transport_orders" fields={ORDER_FIELDS} initial={oForm} title={oForm.id ? t('crud.edit') : t('sub.newOrder')} onClose={() => setOForm(null)} onSaved={orders.reload} />}
      {sForm && <EntityForm table="subcontractors" fields={SUBCONTRACTOR_FIELDS} initial={sForm} title={sForm.id ? t('crud.edit') : t('sub.newSub')} onClose={() => setSForm(null)} onSaved={subs.reload} />}
    </>
  )
}
