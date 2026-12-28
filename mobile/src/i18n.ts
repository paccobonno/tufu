import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { Alert, I18nManager } from 'react-native'
import { reloadAppAsync } from 'expo'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Localization from 'expo-localization'
import fr from './locales/fr.json'
import ar from './locales/ar.json'
import en from './locales/en.json'
import es from './locales/es.json'

export const LANGS = [
  { code: 'fr', label: 'Français' }, { code: 'ar', label: 'العربية' },
  { code: 'en', label: 'English' }, { code: 'es', label: 'Español' },
] as const

const device = Localization.getLocales()[0]?.languageCode ?? 'fr'
const initial = ['fr', 'ar', 'en', 'es'].includes(device) ? device : 'fr'

i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr }, ar: { translation: ar }, en: { translation: en }, es: { translation: es } },
  lng: initial,
  fallbackLng: 'fr',
  interpolation: { escapeValue: false },
})

AsyncStorage.getItem('tufu-lang').then((l) => { if (l && l !== i18n.language) i18n.changeLanguage(l) })

/** Change la langue ; le passage de ou vers l'arabe retourne l'interface, ce qui demande de relancer l'app (fait tout seul). */
export async function setLanguage(code: string) {
  await AsyncStorage.setItem('tufu-lang', code)
  await i18n.changeLanguage(code)
  const rtl = code === 'ar'
  if (I18nManager.isRTL === rtl) return
  I18nManager.allowRTL(rtl)
  I18nManager.forceRTL(rtl)
  try { await reloadAppAsync('language') } catch { Alert.alert('TUFU', i18n.t('app.restart')) }
}

/** Dates dans la langue choisie dans l'app, pas dans celle du téléphone. */
export const locale = () => ({ fr: 'fr-MA', ar: 'ar-MA', en: 'en-GB', es: 'es-ES' } as Record<string, string>)[i18n.language] ?? 'fr-MA'
/** Dates : le français du Maroc abrège juin en « jui. », trop proche de « juil. ». */
export const dateLocale = () => (locale() === 'fr-MA' ? 'fr-FR' : locale())

export default i18n
