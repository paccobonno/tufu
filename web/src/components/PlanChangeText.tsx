import { useTranslation } from 'react-i18next'
import { day, money } from '../lib/i18n'
import type { Quote } from '../lib/plan'

/** Explique en une phrase ce que le changement coûte (ou rapporte) et quand. */
export default function PlanChangeText({ q, timing }: { q: Quote; timing: 'now' | 'next' }) {
  const { t } = useTranslation()
  const amount = `\u2068${money(Math.abs(q.difference))} ${q.currency}\u2069`
  if (timing === 'next') return <>{t('plan.effNext', { date: day(q.next_date) })}</>
  if (q.effect === 'none') return <>{t('plan.effNone')}</>
  if (q.effect === 'update') return <>{t(q.difference > 0 ? 'plan.effAdd' : 'plan.effCut', { amount })}</>
  return <>{t(q.effect === 'invoice' ? 'plan.effInvoice' : 'plan.effCredit', { amount })}</>
}
