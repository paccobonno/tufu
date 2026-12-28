import i18n, { dateLocale } from './i18n'
import type { Mission } from './driver'

// \u2068…\u2069 : en arabe, une date ou un nombre ne se mélange pas à la référence voisine
/** Trajet : en arabe la phrase se lit de droite à gauche, le départ est donc à droite et la flèche se retourne. */
export const trip = (m: Pick<Mission, 'origin' | 'destination'>) => `\u2068${m.origin}\u2069 ${i18n.language === 'ar' ? '←' : '→'} \u2068${m.destination}\u2069`
export const fmtDay = (d: string | null) => (d ? `\u2068${new Date(d).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short' })}\u2069` : '—')
