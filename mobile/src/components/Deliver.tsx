import { useRef, useState } from 'react'
import { Modal, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import SignatureScreen, { type SignatureViewRef } from 'react-native-signature-canvas'
import { decode } from 'base64-arraybuffer'
import { supabase } from '../supabase'
import { useTheme } from '../theme'
import { Btn, T, useToast, ToastProvider } from '../ui'
import type { Me, Mission } from '../driver'
import Icon from './Icon'
import { trip } from '../format'

/** Livraison : le client signe, puis l'écran confirme et annonce la suite. */
export default function Deliver({ mission, me, client, next, open, onClose, onDelivered }: { mission: Mission; me: Me; client?: string; next?: Mission; open: boolean; onClose: () => void; onDelivered: () => void }) {
  const { c } = useTheme()
  const [done, setDone] = useState(false)
  const close = () => { if (done) { setDone(false); onDelivered() } else onClose() }
  return (
    <Modal visible={open} animationType="slide" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.bg }}><ToastProvider key={String(done)}>{done ? <Done mission={mission} next={next} onClose={close} /> : <Sign mission={mission} me={me} client={client} onClose={onClose} onDone={() => setDone(true)} />}</ToastProvider></View>
    </Modal>
  )
}

function Sign({ mission, me, client, onClose, onDone }: { mission: Mission; me: Me; client?: string; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation(), { c } = useTheme(), inset = useSafeAreaInsets(), toast = useToast()
  const pad = useRef<SignatureViewRef>(null), [busy, setBusy] = useState(false)
  const save = async (dataUrl: string) => {
    setBusy(true)
    try {
      const path = `${me.company_id}/${mission.id}.png`
      const up = await supabase.storage.from('signatures').upload(path, decode(dataUrl.replace(/^data:image\/\w+;base64,/, '')), { contentType: 'image/png', upsert: true })
      const { error } = up.error ? up : await supabase.from('missions').update({ status: 'delivered', signature_path: path }).eq('id', mission.id)
      if (error) throw error
      onDone()
    } catch { toast(t('driver.notSaved')) } finally { setBusy(false) }   // rien n'est perdu : la signature reste à l'écran
  }
  return (
    <View style={{ flex: 1, padding: 18, paddingTop: inset.top + 12, paddingBottom: inset.bottom + 16, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} style={{ width: 48, height: 48, borderRadius: 17, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" /></Pressable>
        <View style={{ flex: 1 }}><T w={700} size={21}>{t('driver.sign')}</T><T mut size={14} numberOfLines={1}>{[client, mission.destination].filter(Boolean).join(' · ')}</T></View>
      </View>
      <View style={{ flex: 1, borderRadius: 26, overflow: 'hidden', backgroundColor: '#fff', borderWidth: 1.5, borderColor: c.line }}>
        <SignatureScreen ref={pad} onOK={save} onEmpty={() => toast(t('drv.signFirst'))} webStyle=".m-signature-pad--footer{display:none}.m-signature-pad{box-shadow:none;border:0;margin:0}body,html{background:#fff}" />
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 62, left: 28, right: 28, borderTopWidth: 1.5, borderColor: '#c9d5ef' }}><T size={13} color="#56648a" center style={{ marginTop: 8 }}>{t('drv.signHere')}</T></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn title={t('driver.clear')} kind="plain" onPress={() => pad.current?.clearSignature()} style={{ flex: 1 }} disabled={busy} />
        <Btn title={t('driver.confirm')} icon="check" busy={busy} onPress={() => pad.current?.readSignature()} style={{ flex: 2 }} />
      </View>
    </View>
  )
}

function Done({ mission, next, onClose }: { mission: Mission; next?: Mission; onClose: () => void }) {
  const { t } = useTranslation(), { c } = useTheme(), inset = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, padding: 22, paddingTop: inset.top + 22, paddingBottom: inset.bottom + 18, justifyContent: 'space-between' }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 9 }}>
        <View style={{ width: 118, height: 118, borderRadius: 44, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}><Icon name="check" size={56} color={c.ok} width={2.6} /></View>
        <T w={700} size={28} center>{t('drv.deliveredTitle')}</T>
        <T mut size={16} center>{trip(mission)}</T>
        <T mut center style={{ marginTop: 4 }}>{t('drv.deliveredText')}</T>
      </View>
      <View style={{ gap: 14 }}>
        {next && <View style={{ backgroundColor: c.card, borderRadius: 22, padding: 16, gap: 3 }}><T w={600} size={13.5} color={c.emText}>{t('drv.nextTrip')}</T><T w={700} size={18}>{trip(next)}</T><T mut size={14}>{next.ref}</T></View>}
        <Btn title={t(next ? 'drv.seeNext' : 'drv.close')} onPress={onClose} />
      </View>
    </View>
  )
}
