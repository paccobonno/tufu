import { useTranslation } from 'react-i18next'
import { useTable } from '../lib/data'
import { money } from '../lib/i18n'
import type { Mission, Subcontractor } from '../lib/types'
import Chip from '../components/Chip'
import PageHead from '../components/PageHead'

export default function Subcontracting() {
  const { t } = useTranslation()
  const subs = useTable<Subcontractor>('subcontractors', '*', 'name').rows
  const missions = useTable<Mission>('missions', '*', 'planned_at').rows.filter((m) => m.subcontractor_id)
  return (
    <>
      <PageHead title={t('nav.subcontracting')} />
      <div className="card scroll">
        <table className="stack">
          <thead><tr><th>{t('f.subcontractor')}</th><th>{t('f.ref')}</th><th>{t('f.origin')}</th><th>{t('f.destination')}</th><th className="num">{t('f.subAmount')}</th><th>{t('f.status')}</th></tr></thead>
          <tbody>
            {missions.map((m) => (
              <tr key={m.id}>
                <td data-l={t('f.subcontractor')}><b>{subs.find((s) => s.id === m.subcontractor_id)?.name}</b></td><td data-l={t('f.ref')}>{m.ref}</td>
                <td data-l={t('f.origin')}>{m.origin}</td><td data-l={t('f.destination')}>{m.destination}</td>
                <td data-l={t('f.subAmount')} className="num">{money(m.subcontract_amount ?? 0)}</td>
                <td data-l={t('f.status')}><Chip tone={m.status}>{t(`status.${m.status}`)}</Chip></td>
              </tr>
            ))}
            {!missions.length && <tr><td colSpan={6}>{t('common.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
