import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { I18nManager } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Localization from 'expo-localization'
import { Alert } from 'react-native'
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

/** Change la langue ; l'arabe bascule l'interface en droite-à-gauche (redémarrage de l'app). */
export async function setLanguage(code: string) {
  await AsyncStorage.setItem('tufu-lang', code)
  await i18n.changeLanguage(code)
  const rtl = code === 'ar'
  if (I18nManager.isRTL !== rtl) {
    I18nManager.allowRTL(rtl)
    I18nManager.forceRTL(rtl)
    // Le sens d'écriture s'applique au prochain démarrage de l'app
    Alert.alert('TUFU', i18n.t('app.restart'))
  }
}

/** Dates dans la langue choisie dans l'app, pas dans celle du téléphone. */
export const locale = () => ({ fr: 'fr-MA', ar: 'ar-MA', en: 'en-GB', es: 'es-ES' } as Record<string, string>)[i18n.language] ?? 'fr-MA'

export default i18n
