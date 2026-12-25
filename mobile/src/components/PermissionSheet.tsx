import { useEffect } from 'react'
import { AppState, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors, ui } from '../theme'
import Icon from './Icon'

export type PermStep = 'intro' | 'blocked' | 'background'

/**
 * Explique la localisation avant de la demander (exigence Google Play), puis guide le chauffeur
 * si elle est refusée ou limitée à « Pendant l'utilisation ».
 */
export default function PermissionSheet({ step, onContinue, onForegroundOnly, onClose, onReturn }: {
  step: PermStep | null; onContinue: () => void; onForegroundOnly: () => void; onClose: () => void; onReturn: () => void
}) {
  const { t } = useTranslation()
  // Retour depuis les réglages du téléphone : on revérifie automatiquement
  useEffect(() => {
    if (step !== 'blocked' && step !== 'background') return
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') onReturn() })
    return () => sub.remove()
  }, [step, onReturn])

  const icon = step === 'intro' ? 'pin' : step === 'blocked' ? 'lock' : 'moon'
  return (
    <Modal visible={!!step} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.back}>
        <View style={s.box}>
          <View style={s.icon}><Icon name={icon} size={30} color={colors.deep} /></View>
          <Text style={s.h}>{t(`perm.${step}.title`)}</Text>
          <Text style={s.p}>{t(`perm.${step}.body`)}</Text>
          {step === 'intro' && (
            <View style={s.list}>
              {['perm.why1', 'perm.why2', 'perm.why3'].map((k) => <View key={k} style={s.why}><Icon name="check" size={18} color={colors.em} /><Text style={[s.li, { flex: 1 }]}>{t(k)}</Text></View>)}
            </View>
          )}
          {step !== 'intro' && (
            <View style={s.steps}>
              {[1, 2, 3].map((n) => <Text key={n} style={s.li}><Text style={s.n}>{n}. </Text>{t(`perm.${step}.s${n}`)}</Text>)}
            </View>
          )}
          {step === 'intro' && <Pressable style={[ui.btn, ui.btnEm]} onPress={onContinue}><Text style={[ui.btnText, ui.btnTextDark]}>{t('perm.continue')}</Text></Pressable>}
          {step !== 'intro' && <Pressable style={[ui.btn, ui.btnEm]} onPress={() => Linking.openSettings()}><Text style={[ui.btnText, ui.btnTextDark]}>{t('perm.openSettings')}</Text></Pressable>}
          {step === 'background' && <Pressable style={[ui.btn, ui.btnSoft]} onPress={onForegroundOnly}><Text style={[ui.btnText, ui.btnTextDark]}>{t('perm.fgOnly')}</Text></Pressable>}
          <Pressable style={s.later} onPress={onClose}><Text style={s.laterT}>{t('perm.later')}</Text></Pressable>
        </View>
      </View>
    </Modal>
  )
}
const s = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(4,20,13,0.6)', justifyContent: 'center', padding: 20 },
  box: { backgroundColor: colors.white, borderRadius: 24, padding: 22, gap: 12 },
  icon: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.pink, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  why: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  h: { fontSize: 22, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  p: { fontSize: 15, color: colors.mut, textAlign: 'center', lineHeight: 21 },
  list: { backgroundColor: colors.soft, borderRadius: 14, padding: 14, gap: 8 },
  steps: { backgroundColor: colors.pink, borderRadius: 14, padding: 14, gap: 8 },
  li: { fontSize: 15, color: colors.ink, lineHeight: 21 }, n: { fontWeight: '800' },
  later: { alignItems: 'center', paddingVertical: 6 }, laterT: { color: colors.mut, fontWeight: '600' },
})
