import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase'
import { colors, ui } from '../theme'
import LangPicker from '../LangPicker'
import Logo from '../components/Logo'

export default function LoginScreen() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const forgot = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { Alert.alert(t('auth.reset'), t('auth.resetHint')); return }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: 'https://tufu.pages.dev' })
    Alert.alert(t('auth.reset'), t(error ? 'err.network' : 'auth.resetSent'))
  }
  const submit = async () => {
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setError(!!error)
    setBusy(false)
  }
  return (
    <KeyboardAvoidingView style={s.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Logo size={60} />
      <View style={s.card}>
        <Text style={s.h}>{t('auth.title')}</Text>
        <Text style={ui.label}>{t('auth.email')}</Text>
        <TextInput style={ui.input} autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} />
        <Text style={[ui.label, { marginTop: 12 }]}>{t('auth.password')}</Text>
        <TextInput style={ui.input} secureTextEntry autoComplete="password" value={password} onChangeText={setPassword} />
        {error && <Text style={s.err}>{t('auth.error')}</Text>}
        <Pressable style={[ui.btn, ui.btnEm, { marginTop: 16, opacity: busy ? 0.5 : 1 }]} onPress={submit} disabled={busy}>
          <Text style={ui.btnText}>{t('auth.submit')}</Text>
        </Pressable>
        <Pressable onPress={forgot} style={{ alignSelf: 'center', padding: 12, marginTop: 4 }}><Text style={{ color: colors.em, fontWeight: '700' }}>{t('auth.forgot')}</Text></Pressable>
      </View>
      <LangPicker />
    </KeyboardAvoidingView>
  )
}
const s = StyleSheet.create({
  wrap: { flex: 1, padding: 20, justifyContent: 'center', gap: 18 },
  card: { backgroundColor: colors.white, borderRadius: 22, padding: 20 },
  h: { fontSize: 26, fontWeight: '800', marginBottom: 14, color: colors.ink },
  err: { color: colors.red, marginTop: 10 },
})
