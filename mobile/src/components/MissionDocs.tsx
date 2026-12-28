import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Image, Modal, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import * as ImagePicker from 'expo-image-picker'
import { decode } from 'base64-arraybuffer'
import { supabase } from '../supabase'
import { dateLocale } from '../i18n'
import { useTheme } from '../theme'
import { Btn, Card, Sheet, T, Tap, Title, useToast } from '../ui'
import Icon, { type IconName } from './Icon'

const KINDS = ['delivery_note', 'cmr', 'fuel', 'toll', 'damage', 'other'] as const
type Kind = typeof KINDS[number]
const ICON: Record<Kind, IconName> = { delivery_note: 'list', cmr: 'truck', fuel: 'box', toll: 'missions', damage: 'alert', other: 'image' }
interface Doc { id: string; kind: Kind; path: string; created_at: string; url?: string }

/** Documents d'une mission : on touche « Ajouter », on choisit le type, on photographie. */
export default function MissionDocs({ missionId, companyId, driverId, ask, onAsked }: { missionId: string; companyId: string; driverId: string; ask?: boolean; onAsked?: () => void }) {
  const { t } = useTranslation(), { c } = useTheme(), toast = useToast(), inset = useSafeAreaInsets()
  const [docs, setDocs] = useState<Doc[]>([]), [kind, setKind] = useState<Kind>('delivery_note')
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [view, setView] = useState<Doc | null>(null)
  useEffect(() => { if (ask) { setOpen(true); onAsked?.() } }, [ask, onAsked])

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('mission_documents').select('id, kind, path, created_at').eq('mission_id', missionId).order('created_at', { ascending: false })
    if (error) return
    const rows = (data ?? []) as Doc[]
    if (rows.length) {
      const { data: signed } = await supabase.storage.from('mission-docs').createSignedUrls(rows.map((r) => r.path), 3600)
      rows.forEach((r, i) => { r.url = signed?.[i]?.signedUrl ?? undefined })
    }
    setDocs(rows)
  }, [missionId])
  useEffect(() => { setDocs([]); load().catch(() => {}) }, [load])

  const add = async (from: 'camera' | 'library') => {
    try {
      const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!perm.granted) { setOpen(false); toast(t('docs.permDenied')); return }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, base64: true, exif: false }
      const res = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
      if (res.canceled || !res.assets[0]?.base64) return
      setOpen(false); setBusy(true)
      const path = `${companyId}/${missionId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
      const up = await supabase.storage.from('mission-docs').upload(path, decode(res.assets[0].base64), { contentType: 'image/jpeg' })
      const { error } = up.error ? up : await supabase.from('mission_documents').insert({ company_id: companyId, mission_id: missionId, driver_id: driverId, kind, path })
      if (error) toast(t('docs.uploadError')); else { toast(t('drv.docSent'), 'ok'); await load() }
    } catch { setOpen(false); toast(t('docs.uploadError')) } finally { setBusy(false) }
  }

  return (
    <>
      <Title right={docs.length ? <T w={600} mut>{docs.length}</T> : undefined}>{t('drv.docs')}</Title>
      <Card style={{ padding: 14 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Tap onPress={() => setOpen(true)} disabled={busy} style={{ width: '30.8%', height: 104, borderRadius: 17, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.em, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 4 }}>
            {busy ? <ActivityIndicator color={c.em} /> : <Icon name="camera" size={24} color={c.emText} />}<T w={600} size={13} color={c.emText} center>{t('drv.add')}</T>
          </Tap>
          {docs.map((d) => (
            <Tap key={d.id} onPress={() => setView(d)} label={t(`docs.kind.${d.kind}`)} style={{ width: '30.8%', height: 104, borderRadius: 17, overflow: 'hidden', backgroundColor: c.soft, justifyContent: 'flex-end' }}>
              {d.url && <Image source={{ uri: d.url }} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />}
              <View style={{ backgroundColor: 'rgba(9,24,58,0.78)', paddingHorizontal: 8, paddingVertical: 4 }}><T w={600} size={11.5} color="#fff" numberOfLines={1}>{t(`docs.kind.${d.kind}`)}</T></View>
            </Tap>
          ))}
          {!docs.length && <View style={{ flex: 1, minHeight: 104, justifyContent: 'center' }}><T mut size={14}>{t('drv.docsHint')}</T></View>}
        </View>
      </Card>

      <Sheet open={open} onClose={() => setOpen(false)} title={t('drv.whichDoc')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 6 }} accessibilityRole="radiogroup">
          {KINDS.map((k) => { const on = kind === k; return (
            <Tap key={k} role="radio" selected={on} onPress={() => setKind(k)} style={{ width: '48.5%', minHeight: 62, borderRadius: 17, borderWidth: 1.5, borderColor: on ? c.em : c.line, backgroundColor: on ? c.tint : c.card, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 8 }}>
              <Icon name={ICON[k]} size={20} color={on ? c.emText : c.mut} /><T w={600} size={14} style={{ flex: 1 }}>{t(`docs.kind.${k}`)}</T>
            </Tap>) })}
        </View>
        <Btn title={t('drv.takePhoto')} icon="camera" onPress={() => add('camera')} />
        <Btn title={t('drv.fromGallery')} icon="image" kind="soft" onPress={() => add('library')} />
      </Sheet>

      <Modal visible={!!view} transparent animationType="fade" onRequestClose={() => setView(null)} statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, backgroundColor: 'rgba(3,8,20,0.96)', paddingTop: inset.top + 10, paddingBottom: inset.bottom + 14, paddingHorizontal: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}><T w={700} size={17} color="#fff">{view ? t(`docs.kind.${view.kind}`) : ''}</T><T size={13.5} color="#a9bbe4">{view ? new Date(view.created_at).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</T></View>
            <Pressable onPress={() => setView(null)} accessibilityRole="button" accessibilityLabel={t('common.close')} style={{ width: 48, height: 48, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.13)', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color="#fff" /></Pressable>
          </View>
          {view?.url && <Image source={{ uri: view.url }} style={{ flex: 1, width: '100%' }} resizeMode="contain" />}
        </View>
      </Modal>
    </>
  )
}
