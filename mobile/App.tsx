import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './src/supabase'
import { colors } from './src/theme'
import LoginScreen from './src/screens/LoginScreen'
import MissionScreen from './src/screens/MissionScreen'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      {session === undefined ? <ActivityIndicator style={{ flex: 1 }} color={colors.white} /> : session ? <MissionScreen /> : <LoginScreen />}
    </View>
  )
}
const s = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.deep } })
