import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useColorScheme } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'

/** Couleurs du site (web/src/styles.css) : bleu nuit, bleu vif, cartes blanches ; thème clair par défaut, sombre au choix. */
const light = {
  bg: '#eaf0fe', card: '#fbfcff', soft: '#eef3ff', line: '#dfe7f8', ink: '#0b1a3c', mut: '#56648a',
  em: '#0a66ff', emText: '#0a5be6', tint: '#e3ecff', ok: '#0b7d4b', okBg: '#d5f5e5', warn: '#7a3f00', warnBg: '#ffe8cc', red: '#d02a42', redBg: '#ffe3e7', shadow: 0.09,
}
export type Colors = typeof light
const dark: Colors = {
  bg: '#060d20', card: '#0e1932', soft: '#14213f', line: '#213159', ink: '#e8eefc', mut: '#97a6c9',
  em: '#0a66ff', emText: '#6ea6ff', tint: '#16264d', ok: '#4cd795', okBg: '#0e3a29', warn: '#ffd9a8', warnBg: '#4a2f0d', red: '#ff7385', redBg: '#47141f', shadow: 0.35,
}
/** Bandeau bleu nuit : identique dans les deux thèmes, comme le menu du site. */
export const night = { bg: '#09183a', raised: 'rgba(255,255,255,0.09)', line: 'rgba(255,255,255,0.16)', ink: '#ffffff', mut: '#a9bbe4', orange: '#fba118', blue: '#5b9bff', green: '#4cd795' }

export type ThemeChoice = 'light' | 'dark' | 'auto'
export const THEMES: ThemeChoice[] = ['light', 'dark', 'auto']
const Ctx = createContext<{ c: Colors; dark: boolean; choice: ThemeChoice; setChoice: (t: ThemeChoice) => void }>({ c: light, dark: false, choice: 'light', setChoice: () => {} })

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme()
  const [choice, set] = useState<ThemeChoice>('light')
  useEffect(() => { AsyncStorage.getItem('tufu-theme').then((v) => { if (v && THEMES.includes(v as ThemeChoice)) set(v as ThemeChoice) }).catch(() => {}) }, [])
  const isDark = choice === 'dark' || (choice === 'auto' && system === 'dark')
  const value = useMemo(() => ({ c: isDark ? dark : light, dark: isDark, choice, setChoice: (t: ThemeChoice) => { set(t); AsyncStorage.setItem('tufu-theme', t).catch(() => {}) } }), [isDark, choice])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
export const useTheme = () => useContext(Ctx)
