import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import fr from '@locales/fr.json'
import ar from '@locales/ar.json'
import en from '@locales/en.json'
import es from '@locales/es.json'

export const LANGS = [
  { code: 'fr', label: 'Français' },
  { code: 'ar', label: 'العربية' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
] as const

const saved = (() => { try { return localStorage.getItem('tufu-lang') } catch { return null } })()

i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr }, ar: { translation: ar }, en: { translation: en }, es: { translation: es } },
  lng: saved ?? 'fr',
  fallbackLng: 'fr',
  interpolation: { escapeValue: false },
})

const applyDir = (lng: string) => {
  document.documentElement.lang = lng
  document.documentElement.dir = lng === 'ar' ? 'rtl' : 'ltr'
}
applyDir(i18n.language)
i18n.on('languageChanged', (lng) => {
  applyDir(lng)
  try { localStorage.setItem('tufu-lang', lng) } catch { /* ignore */ }
})

export const locale = () => ({ fr: 'fr-MA', ar: 'ar-MA', en: 'en-GB', es: 'es-ES' } as Record<string, string>)[i18n.language] ?? 'fr-MA'
/** Dates : le français du Maroc abrège juin en « jui. », trop proche de « juil. ». */
export const dateLocale = () => (locale() === 'fr-MA' ? 'fr-FR' : locale())
export const money = (n: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 }).format(n)
export const day = (d: string | null) => (d ? new Date(d).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
export const dateTime = (d: string | null) => (d ? new Date(d).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
export const daysUntil = (d: string | null) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86400e3) : null)

export default i18n
