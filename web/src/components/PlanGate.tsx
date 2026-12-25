import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { allows, usePlan } from '../lib/plan'
import { useProfile } from '../lib/session'
import Icon from './Icon'
import PageHead from './PageHead'

/** Page d'une fonction réservée à certaines offres : contenu si incluse, sinon invitation à changer d'offre. */
export default function PlanGate({ feature, children }: { feature: string; children: ReactNode }) {
  const { t } = useTranslation()
  const plan = usePlan()
  const owner = useProfile().role === 'owner'
  if (allows(plan, feature)) return <>{children}</>
  return (
    <>
      <PageHead title={t(`nav.${feature}`)} />
      <div className="card lockd">
        <span className="ki"><Icon name="lock" size={28} /></span>
        <h2>{t('plan.lockedTitle', { plan: plan?.name })}</h2>
        <p className="note">{t(owner ? 'plan.lockedOwner' : 'plan.lockedOperator')}</p>
        {owner && <Link className="btn em" to="/subscription">{t('plan.see')}</Link>}
      </div>
    </>
  )
}
