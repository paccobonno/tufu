import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'

// Valeurs publiques du projet (adresse + clé « anon »), injectées au build par EAS (variables EXPO_PUBLIC_*).
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://gjxxiisnuryzkdbdkgbv.supabase.co'
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''

export const supabase = createClient(url, key, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
})
