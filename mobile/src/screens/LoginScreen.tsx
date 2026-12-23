import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase'
import { colors, ui } from '../theme'
import LangPicker from '../LangPicker'

export default function LoginScreen() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setError(!!error)
    setBusy(false)
  }
  return (
    <KeyboardAvoidingView style={s.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Text style={s.logo}>TUFU</Text>
      <View style={s.card}>
        <Text style={s.h}>{t('auth.title')}</Text>
        <Text style={ui.label}>{t('auth.email')}</Text>
        <TextInput style={ui.input} autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} />
        <Text style={[ui.label, { marginTop: 12 }]}>{t('auth.password')}</Text>
        <TextInput style={ui.input} secureTextEntry autoComplete="password" value={password} onChangeText={setPassword} />
        {error && <Text style={s.err}>{t('auth.error')}</Text>}
        <Pressable style={[ui.btn, ui.btnEm, { marginTop: 16, opacity: busy ? 0.5 : 1 }]} onPress={submit} disabled={busy}>
          <Text style={[ui.btnText, ui.btnTextDark]}>{t('auth.submit')}</Text>
        </Pressable>
      </View>
      <LangPicker />
    </KeyboardAvoidingView>
  )
}
const s = StyleSheet.create({
  wrap: { flex: 1, padding: 20, justifyContent: 'center', gap: 18 },
  logo: { fontSize: 44, fontWeight: '800', color: colors.deep },
  card: { backgroundColor: colors.white, borderRadius: 22, padding: 20 },
  h: { fontSize: 26, fontWeight: '800', marginBottom: 14, color: colors.ink },
  err: { color: colors.red, marginTop: 10 },
})
