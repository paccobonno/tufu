import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Session } from '@supabase/supabase-js'
import { CACHE } from './src/driver'
import { useAppFonts } from './src/fonts'
import { supabase } from './src/supabase'
import { night, ThemeProvider } from './src/theme'
import { ToastProvider } from './src/ui'
import Home from './src/screens/Home'
import LoginScreen from './src/screens/LoginScreen'

SplashScreen.preventAutoHideAsync().catch(() => {})

export default function App() {
  const [session, setSession] = useState<Session | 'offline' | null | undefined>(undefined)
  const fonts = useAppFonts(), ready = fonts && session !== undefined
  useEffect(() => {
    // Session expirée sans réseau : le chauffeur déjà connu garde sa mission à l'écran, il n'a pas à se reconnecter
    const known = async () => setSession((await AsyncStorage.getItem(CACHE).catch(() => null)) ? 'offline' : null)
    supabase.auth.getSession().then(({ data, error }) => (data.session || !error ? setSession(data.session) : known()), known)
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (e !== 'INITIAL_SESSION') setSession(s) })
    return () => data.subscription.unsubscribe()
  }, [])
  // L'écran de démarrage reste affiché jusqu'à ce que tout soit prêt : pas d'écran vide
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}) }, [ready])
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <View style={{ flex: 1, backgroundColor: night.bg }}>
          <StatusBar style="light" />
          {ready && <ToastProvider>{session ? <Home /> : <LoginScreen />}</ToastProvider>}
        </View>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
