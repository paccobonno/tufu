import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import * as ImagePicker from 'expo-image-picker'
import { decode } from 'base64-arraybuffer'
import { supabase } from '../supabase'
import { locale } from '../i18n'
import { colors, ui } from '../theme'
import Icon from './Icon'

const KINDS = ['delivery_note', 'cmr', 'fuel', 'toll', 'damage', 'other'] as const
type Kind = typeof KINDS[number]
interface Doc { id: string; kind: Kind; path: string; created_at: string; url?: string }

/** Photos des documents d'une mission : prise de vue, galerie, archive consultable. */
export default function MissionDocs({ missionId, companyId, driverId }: { missionId: string; companyId: string; driverId: string }) {
  const { t } = useTranslation()
  const [docs, setDocs] = useState<Doc[]>([])
  const [kind, setKind] = useState<Kind>('delivery_note')
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<Doc | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase.from('mission_documents').select('id, kind, path, created_at').eq('mission_id', missionId).order('created_at', { ascending: false })
    const rows = (data ?? []) as Doc[]
    if (rows.length) {
      const { data: signed } = await supabase.storage.from('mission-docs').createSignedUrls(rows.map((r) => r.path), 3600)
      rows.forEach((r, i) => { r.url = signed?.[i]?.signedUrl ?? undefined })
    }
    setDocs(rows)
  }, [missionId])
  useEffect(() => { load() }, [load])

  const add = async (from: 'camera' | 'library') => {
    const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) { Alert.alert(t('docs.title'), t('docs.permDenied')); return }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, base64: true, exif: false }
    const res = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
    if (res.canceled || !res.assets[0]?.base64) return
    setBusy(true)
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const path = `${companyId}/${missionId}/${id}.jpg`
    const up = await supabase.storage.from('mission-docs').upload(path, decode(res.assets[0].base64), { contentType: 'image/jpeg' })
    const { error } = up.error ? up : await supabase.from('mission_documents').insert({ company_id: companyId, mission_id: missionId, driver_id: driverId, kind, path })
    setBusy(false)
    if (error) Alert.alert(t('docs.title'), t('docs.uploadError')); else load()
  }

  return (
    <View style={s.box}>
      <Text style={s.h}>{t('docs.title')} {docs.length ? `(${docs.length})` : ''}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {KINDS.map((k) => (
          <Pressable key={k} onPress={() => setKind(k)} style={[s.chip, kind === k && s.chipOn]}><Text style={[s.chipT, kind === k && { color: colors.white }]}>{t(`docs.kind.${k}`)}</Text></Pressable>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable style={[ui.btn, s.add]} onPress={() => add('camera')} disabled={busy}><Icon name="camera" color={colors.white} /><Text style={ui.btnText}>{t('docs.camera')}</Text></Pressable>
        <Pressable style={[ui.btn, ui.btnSoft, s.add]} onPress={() => add('library')} disabled={busy}><Icon name="image" /><Text style={[ui.btnText, ui.btnTextDark]}>{t('docs.library')}</Text></Pressable>
      </View>
      {busy && <ActivityIndicator color={colors.em} />}
      {docs.length ? (
        <View style={s.grid}>
          {docs.map((d) => (
            <Pressable key={d.id} style={s.thumb} onPress={() => setView(d)}>
              {d.url ? <Image source={{ uri: d.url }} style={s.img} /> : <View style={[s.img, { backgroundColor: colors.soft }]} />}
              <Text style={s.cap} numberOfLines={1}>{t(`docs.kind.${d.kind}`)}</Text>
            </Pressable>
          ))}
        </View>
      ) : <Text style={s.empty}>{t('docs.empty')}</Text>}

      <Modal visible={!!view} transparent animationType="fade" onRequestClose={() => setView(null)}>
        <Pressable style={s.viewer} onPress={() => setView(null)}>
          {view?.url && <Image source={{ uri: view.url }} style={{ width: '100%', height: '80%' }} resizeMode="contain" />}
          <Text style={{ color: colors.white, marginTop: 10 }}>{view ? `${t(`docs.kind.${view.kind}`)} · ${new Date(view.created_at).toLocaleString(locale())}` : ''}</Text>
        </Pressable>
      </Modal>
    </View>
  )
}
const s = StyleSheet.create({
  box: { backgroundColor: colors.white, borderWidth: 2, borderColor: colors.line, borderRadius: 18, padding: 14, gap: 10 },
  h: { fontSize: 18, fontWeight: '800', color: colors.ink },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: colors.soft },
  chipOn: { backgroundColor: colors.ink }, chipT: { fontWeight: '600', color: colors.ink, fontSize: 13 },
  add: { flex: 1, flexDirection: 'row', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: '31%' }, img: { width: '100%', aspectRatio: 1, borderRadius: 10 },
  cap: { fontSize: 11, color: colors.mut, marginTop: 2 },
  empty: { color: colors.mut, fontSize: 13 },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', padding: 12 },
})
