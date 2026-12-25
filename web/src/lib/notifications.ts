import type { TFunction } from 'i18next'
import { cash } from './bills'
import { day, locale } from './i18n'

export interface Notif { id: string; kind: string; tone: 'info' | 'good' | 'warn' | 'bad'; params: Record<string, string | number>; link: string | null; read_at: string | null; created_at: string }
export const NOTIF_COLS = 'id, kind, tone, params, link, read_at, created_at'

export function ago(iso: string) {
  const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  const f = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto', style: 'short' })
  if (s > -60) return f.format(0, 'minute')
  if (s > -3600) return f.format(Math.round(s / 60), 'minute')
  if (s > -86400) return f.format(Math.round(s / 3600), 'hour')
  if (s > -7 * 86400) return f.format(Math.round(s / 86400), 'day')
  return day(iso)
}
export function notifText(n: Notif, t: TFunction) {
  const p: Record<string, string | number> = { ...n.params }
  if (p.date) p.date = day(String(p.date))
  if (p.amount != null) p.amount = `${cash(Number(p.amount), String(p.currency ?? 'MAD'))}`
  if (p.paper) p.paper = t(`f.${p.paper}`)
  // isolation du sens d'écriture : une immatriculation ou une référence reste lisible dans une phrase en arabe
  for (const k in p) p[k] = `\u2068${p[k]}\u2069`
  return String(t(`nt.${n.kind}`, p))
}
