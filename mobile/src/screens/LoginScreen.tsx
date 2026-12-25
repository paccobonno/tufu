import { useState } from 'react'
import { KeyboardAvoidingView, Pressable, ScrollView, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase'
import { LANGS, setLanguage } from '../i18n'
import { face } from '../fonts'
import { night, useTheme } from '../theme'
import { Btn, Card, T, Tap, useToast } from '../ui'
import Icon, { type IconName } from '../components/Icon'
import Logo from '../components/Logo'
import RouteLine from '../components/RouteLine'

export default function LoginScreen() {
  const { t, i18n } = useTranslation(), { c } = useTheme(), inset = useSafeAreaInsets(), toast = useToast()
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [show, setShow] = useState(false), [focus, setFocus] = useState('')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const forgot = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError(t('auth.resetHint')); return }
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: 'https://tufu.pages.dev' })
    toast(t(e ? 'err.network' : 'auth.resetSent'), e ? 'bad' : 'ok')
  }
  const submit = async () => {
    setBusy(true); setError('')
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (e) setError(t(/network|fetch/i.test(e.message) ? 'err.network' : 'auth.error'))
    setBusy(false)
  }
  const field = (k: string, icon: IconName, input: React.ReactNode, end?: React.ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 56, paddingHorizontal: 15, borderRadius: 17, borderWidth: 1.5, borderColor: focus === k ? c.em : c.line, backgroundColor: c.soft }}>
      <Icon name={icon} size={20} color={focus === k ? c.emText : c.mut} />{input}{end}
    </View>
  )
  const text = { flex: 1, minWidth: 0, fontSize: 16, color: c.ink, paddingVertical: 14, ...face(500, i18n.language === 'ar') }
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: night.bg }} behavior="padding">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 20, paddingTop: inset.top + 28, paddingBottom: inset.bottom + 20, justifyContent: 'space-between', gap: 22 }}>
        <View style={{ gap: 6 }}>
          <Logo size={48} />
          <View style={{ marginVertical: 8 }}><RouteLine k={0.42} moving /></View>
          <T w={700} size={30} color="#fff">{t('drv.welcome')}</T>
          <T size={16} color={night.mut}>{t('drv.welcomeSub')}</T>
        </View>
        <Card style={{ padding: 20, gap: 12, borderRadius: 28 }}>
          <T w={600} size={14}>{t('auth.email')}</T>
          {field('email', 'user', <TextInput style={text} accessibilityLabel={t('auth.email')} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} onFocus={() => setFocus('email')} onBlur={() => setFocus('')} />)}
          <T w={600} size={14} style={{ marginTop: 4 }}>{t('auth.password')}</T>
          {field('pass', 'lock', <TextInput style={text} accessibilityLabel={t('auth.password')} secureTextEntry={!show} autoCapitalize="none" autoComplete="password" value={password} onChangeText={setPassword} onSubmitEditing={submit} onFocus={() => setFocus('pass')} onBlur={() => setFocus('')} />,
            <Pressable onPress={() => setShow(!show)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t(show ? 'drv.hidePass' : 'drv.showPass')}><Icon name="eye" size={21} color={show ? c.emText : c.mut} /></Pressable>)}
          {!!error && <T w={500} size={14.5} color={c.red} accessibilityLiveRegion="polite">{error}</T>}
          <Btn title={t('auth.submit')} onPress={submit} busy={busy} disabled={!email.trim() || !password} style={{ marginTop: 6 }} />
          <Pressable onPress={forgot} style={{ alignSelf: 'center', padding: 10 }} accessibilityRole="button"><T w={600} color={c.emText}>{t('auth.forgot')}</T></Pressable>
        </Card>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
          {LANGS.map((l) => { const on = i18n.language === l.code; return <Tap key={l.code} role="radio" selected={on} onPress={() => setLanguage(l.code)} style={{ minHeight: 42, paddingHorizontal: 15, justifyContent: 'center', borderRadius: 99, backgroundColor: on ? '#fff' : night.raised }}><T w={600} size={14} color={on ? '#0b1a3c' : '#fff'}>{l.label}</T></Tap> })}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
