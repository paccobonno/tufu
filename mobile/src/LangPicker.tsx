import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { LANGS, setLanguage } from './i18n'
import { colors } from './theme'

export default function LangPicker() {
  const { i18n } = useTranslation()
  return (
    <View style={s.row}>
      {LANGS.map((l) => (
        <Pressable key={l.code} onPress={() => setLanguage(l.code)} style={[s.pill, i18n.language === l.code && s.on]} accessibilityRole="button">
          <Text style={[s.t, i18n.language === l.code && s.tOn]}>{l.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.12)' },
  on: { backgroundColor: colors.white },
  t: { color: colors.white, fontWeight: '600' }, tOn: { color: colors.deep },
})
