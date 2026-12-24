import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { openNavigation, type NavApp } from '../nav'
import { colors, ui } from '../theme'

export interface Place { lat?: number | null; lng?: number | null; label: string; title: string }

/** Choix de l'app de navigation (Google Maps ou Waze) pour une adresse. */
export default function NavSheet({ place, onClose }: { place: Place | null; onClose: () => void }) {
  const { t } = useTranslation()
  const go = async (app: NavApp) => { if (place) await openNavigation(app, place); onClose() }
  return (
    <Modal visible={!!place} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.back} onPress={onClose}>
        <Pressable style={s.sheet}>
          <Text style={s.small}>{place?.title}</Text>
          <Text style={s.h}>{place?.label}</Text>
          <Pressable style={[ui.btn, s.google]} onPress={() => go('google')}><Text style={ui.btnText}>{t('route.google')}</Text></Pressable>
          <Pressable style={[ui.btn, s.waze]} onPress={() => go('waze')}><Text style={[ui.btnText, { color: colors.ink }]}>{t('route.waze')}</Text></Pressable>
          <Pressable style={[ui.btn, ui.btnSoft]} onPress={onClose}><Text style={[ui.btnText, ui.btnTextDark]}>{t('common.cancel')}</Text></Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
const s = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 10, paddingBottom: 32 },
  small: { fontSize: 13, color: colors.mut }, h: { fontSize: 22, fontWeight: '800', color: colors.ink, marginBottom: 6 },
  google: { backgroundColor: '#1a73e8' }, waze: { backgroundColor: '#33ccff' },
})
