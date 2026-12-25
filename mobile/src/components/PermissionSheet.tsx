import { useEffect } from 'react'
import { AppState, Linking, Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../theme'
import { Btn, Sheet, T } from '../ui'
import Icon from './Icon'

export type PermStep = 'intro' | 'blocked' | 'background'

/**
 * Explique la localisation avant de la demander (exigence Google Play), puis guide le chauffeur
 * si elle est refusée ou limitée à « Pendant l'utilisation ».
 */
export default function PermissionSheet({ step, onContinue, onForegroundOnly, onClose, onReturn }: {
  step: PermStep | null; onContinue: () => void; onForegroundOnly: () => void; onClose: () => void; onReturn: () => void
}) {
  const { t } = useTranslation(), { c } = useTheme()
  // Retour depuis les réglages du téléphone : on revérifie automatiquement
  useEffect(() => {
    if (step !== 'blocked' && step !== 'background') return
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') onReturn() })
    return () => sub.remove()
  }, [step, onReturn])
  const lines = step === 'intro' ? ['perm.why1', 'perm.why2', 'perm.why3'] : [1, 2, 3].map((n) => `perm.${step}.s${n}`)
  return (
    <Sheet open={!!step} onClose={onClose} icon={step === 'blocked' ? 'lock' : step === 'background' ? 'phone2' : 'pin'} title={step ? t(`perm.${step}.title`) : ''} text={step ? t(`perm.${step}.body`) : ''}>
      {step && <View style={{ backgroundColor: c.soft, borderRadius: 20, padding: 16, gap: 13, marginBottom: 4 }}>
        {lines.map((k, i) => <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: step === 'intro' ? c.okBg : c.tint, alignItems: 'center', justifyContent: 'center' }}>{step === 'intro' ? <Icon name="check" size={16} color={c.ok} width={2.6} /> : <T w={700} size={14} color={c.emText}>{i + 1}</T>}</View>
          <T w={500} style={{ flex: 1 }}>{t(k)}</T>
        </View>)}
      </View>}
      {step === 'intro' ? <Btn title={t('perm.continue')} onPress={onContinue} /> : <Btn title={t('perm.openSettings')} onPress={() => { Linking.openSettings().catch(() => {}) }} />}
      {step === 'background' && <Btn title={t('perm.fgOnly')} kind="soft" onPress={onForegroundOnly} />}
      <Pressable onPress={onClose} style={{ alignSelf: 'center', padding: 10 }} accessibilityRole="button"><T w={600} mut>{t('perm.later')}</T></Pressable>
    </Sheet>
  )
}
