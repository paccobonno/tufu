import i18n from './i18n'

/** Contrôles de saisie : un message clair sous le champ, avant l'enregistrement. */
export type Check = 'phone' | 'email' | 'ice' | 'if' | 'cin' | 'rib' | 'pct' | 'positive' | 'integer' | 'plate'

const t = (k: string, o: Record<string, unknown> = {}): string => String(i18n.t(k, o as never))
const digits = (s: string) => s.replace(/\D/g, '')

/** Valeur nettoyée : espaces et préfixes retirés, pour enregistrer toujours la même écriture. */
export function clean(check: Check | undefined, v: unknown): unknown {
  if (typeof v !== 'string') return v
  const s = v.trim()
  if (check === 'ice' || check === 'if') return s.replace(/^(ICE|IF)\b[\s:]*/i, '').replace(/[\s.-]/g, '')
  if (check === 'rib') return s.replace(/[\s.-]/g, '')
  if (check === 'cin') return s.replace(/[\s.-]/g, '').toUpperCase()
  if (check === 'email') return s.toLowerCase()
  return s
}

/** Message d'erreur du champ, ou '' si la valeur convient. Un champ vide est contrôlé ailleurs (obligatoire ou non). */
export function checkValue(check: Check | undefined, type: string, value: unknown, label: string): string {
  if (value == null || value === '') return ''
  const s = String(clean(check, String(value)))
  if (!s) return ''
  if (type === 'number') {
    const n = Number(s)
    if (!Number.isFinite(n)) return t('chk.number', { field: label })
    if (n < 0) return t('err.positive', { field: label })
    if (check === 'positive' && n === 0) return t('chk.aboveZero', { field: label })
    if (check === 'pct' && n > 100) return t('chk.pct', { field: label })
    if (check === 'integer' && !Number.isInteger(n)) return t('chk.integer', { field: label })
    return ''
  }
  if (type === 'date') { const y = Number(s.slice(0, 4)); return y < 2000 || y > 2100 || Number.isNaN(Date.parse(s)) ? t('chk.date', { field: label }) : '' }
  const n = digits(s).length
  if (check === 'phone' && (!/^\+?[\d\s().-]+$/.test(s) || n < 8 || n > 15)) return t('chk.phone')
  if (check === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(s)) return t('chk.email')
  if (check === 'ice' && !/^\d{15}$/.test(s)) return t('chk.ice', { n: n || 0 })
  if (check === 'if' && !/^\d{5,10}$/.test(s)) return t('chk.if')
  if (check === 'cin' && !/^(?=.*\d)[A-Z0-9]{4,12}$/.test(s)) return t('chk.cin')
  if (check === 'rib' && !/^\d{24}$/.test(s)) return t('chk.rib', { n: n || 0 })
  if (check === 'plate' && s.length < 4) return t('chk.plate')
  return ''
}

/** Exemple affiché dans le champ vide. */
export const example = (check?: Check) => (check && ['phone', 'email', 'ice', 'if', 'cin', 'rib', 'plate'].includes(check) ? t(`ex.${check}`) : undefined)
