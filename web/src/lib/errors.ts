import i18n from './i18n'

/** Erreur traduite pour l'utilisateur : un message simple et, si on le sait, le champ à corriger. */
export interface FriendlyError { message: string; field?: string }

type Raw = { code?: string; message?: string; details?: string; hint?: string; status?: number } | null | undefined

/** Contraintes connues → champ à corriger et message dédié (clé de traduction). */
const CHECKS: Record<string, [field: string, key: string]> = {
  missions_seal_number_check: ['seal_number', 'err.sealRequired'],
  missions_cancel_reason_check: ['cancel_reason', 'err.cancelRequired'],
  missions_quantity_value_check: ['quantity_value', 'err.positive'],
  missions_quantity_unit_check: ['quantity_unit', 'err.invalid'],
  missions_exit_controls_check: ['exit_controls', 'err.invalid'],
  client_orders_price_check: ['price', 'err.positive'],
  invoices_payment_method_check: ['payment_method', 'err.invalid'],
}

/** Colonnes clés d'une contrainte d'unicité → champ que l'utilisateur peut corriger. */
const UNIQUE_FIELD: Record<string, string> = {
  invoices_company_id_number_key: 'number',
  client_orders_company_id_client_id_reference_key: 'reference',
  fuel_stations_name_key: 'name',
}

const RULES = ['plan_vehicle_limit', 'plan_user_limit', 'plan_driver_limit', 'plan_request_open', 'plan_too_small', 'plan_last_active', 'account_suspended', 'request_not_found', 'member_own_access', 'deal_locked', 'mission_closed', 'invalid_input', 'rate_limited', 'demo_only', 'payment_declared', 'card_unavailable', 'mission_already_invoiced']

const t = (k: string, o: Record<string, unknown> = {}): string => String(i18n.t(k, o as never))

/**
 * Transforme une erreur Supabase / Postgres en message court et compréhensible.
 * `labels` donne le libellé affiché de chaque champ (pour « Ce numéro de facture existe déjà »).
 */
export function friendlyError(e: Raw, labels: Record<string, string> = {}): FriendlyError {
  if (!e) return { message: '' }
  const msg = e.message ?? ''
  const label = (f?: string) => (f && labels[f]) || ''
  // Règles métier levées par la base (offre, demandes)
  const rule = RULES.find((r) => msg.includes(r))
  if (rule) return { message: t(`err.${rule}`) }
  // Doublon (contrainte d'unicité)
  if (e.code === '23505' || /duplicate key/i.test(msg)) {
    const cons = msg.match(/constraint "([^"]+)"/)?.[1] ?? ''
    let field: string | undefined = UNIQUE_FIELD[cons]
    if (!field) {
      const cols = (e.details ?? '').match(/Key \(([^)]+)\)/)?.[1]?.split(',').map((c) => c.trim()).filter((c) => !['company_id', 'client_id'].includes(c))
      field = cols?.[cols.length - 1]
    }
    return { field, message: label(field) ? t('err.duplicateField', { field: label(field) }) : t('err.duplicate') }
  }
  // Champ obligatoire vide
  if (e.code === '23502' || /null value in column/i.test(msg)) {
    const field = msg.match(/column "([^"]+)"/)?.[1]
    return { field, message: label(field) ? t('err.requiredField', { field: label(field) }) : t('err.required') }
  }
  // Règle de validation (check)
  if (e.code === '23514' || /check constraint/i.test(msg)) {
    const cons = msg.match(/constraint "([^"]+)"/)?.[1] ?? ''
    const known = CHECKS[cons]
    if (known) return { field: known[0], message: t(known[1], { field: label(known[0]) }) }
    const field = Object.keys(labels).find((f) => cons.includes(f))
    return { field, message: label(field) ? t('err.invalidField', { field: label(field) }) : t('err.invalid') }
  }
  // Format (nombre, date…) incorrect
  if (e.code === '22P02' || e.code === '22007' || e.code === '22008' || /invalid input syntax/i.test(msg)) return { message: t('err.format') }
  // Élément encore utilisé ailleurs
  if (e.code === '23503' || /foreign key/i.test(msg)) return { message: t('err.inUse') }
  // Droits insuffisants
  if (e.code === '42501' || /row-level security|permission denied/i.test(msg)) return { message: t('err.forbidden') }
  // Connexion
  if (/Invalid login credentials/i.test(msg)) return { message: t('err.login') }
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return { message: t('err.network') }
  if (/Password should be|weak password/i.test(msg)) return { field: 'password', message: t('err.password') }
  return { message: t('err.generic') }
}

/** Fait défiler jusqu'au champ en erreur et lui donne le focus. */
export function focusField(root: HTMLElement | null, field?: string) {
  if (!root || !field) return
  const el = root.querySelector<HTMLElement>(`[data-field="${field}"] input, [data-field="${field}"] select, [data-field="${field}"] textarea, [data-field="${field}"]`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  setTimeout(() => el?.focus?.(), 250)
}
