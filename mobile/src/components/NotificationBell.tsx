import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase'
import { locale } from '../i18n'
import { colors } from '../theme'
import Icon from './Icon'

interface Notif { id: string; kind: string; tone: string; params: Record<string, string | number>; read_at: string | null; created_at: string }
const date = (d: string) => new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })

/** Cloche du chauffeur : missions attribuées, modifiées ou annulées, échéance du permis (migration 0016). */
export default function NotificationBell({ onNew }: { onNew: () => void }) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Notif[]>([])
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const latest = useRef<string | null>(null)
  const refresh = useRef(onNew)
  refresh.current = onNew

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('notifications').select('id, kind, tone, params, read_at, created_at')
      .eq('scope', 'app').order('created_at', { ascending: false }).limit(50)
    setFailed(!!error)
    if (error) return
    const list = (data ?? []) as Notif[]
    setRows(list)
    // une nouveauté est arrivée : la liste des missions est rechargée aussi
    const id = list[0]?.id ?? ''
    if (latest.current !== null && id && id !== latest.current) refresh.current()
    latest.current = id
  }, [])

  useEffect(() => {
    load()
    const ch = supabase.channel('notifications-driver')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => { load() })
      .subscribe()
    const timer = setInterval(load, 60_000)
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') load() })
    return () => { supabase.removeChannel(ch); clearInterval(timer); sub.remove() }
  }, [load])

  const unread = rows.filter((n) => !n.read_at).length
  // Fermer la liste marque comme lues les notifications affichées
  const close = async () => {
    setOpen(false)
    const ids = rows.filter((n) => !n.read_at).map((n) => n.id)
    if (!ids.length) return
    const now = new Date().toISOString()
    setRows((p) => p.map((n) => (n.read_at ? n : { ...n, read_at: now })))
    const { error } = await supabase.rpc('mark_notifications_read', { p_scope: 'app', p_ids: ids })
    if (error) load()
  }
  // \u2068…\u2069 : une référence ou une ville garde son sens d'écriture dans une phrase en arabe
  const text = (n: Notif) => t(`nt.${n.kind}`, Object.fromEntries(Object.entries(n.params).map(([k, v]) => [k, `\u2068${k === 'date' ? date(String(v)) : v}\u2069`])))

  return (
    <>
      <Pressable onPress={() => { setOpen(true); load() }} style={s.btn} accessibilityRole="button" accessibilityLabel={unread ? `${t('nt.title')} (${unread})` : t('nt.title')}>
        <Icon name="bell" color={colors.white} />
        {unread > 0 && <View style={s.badge}><Text style={s.badgeT}>{unread > 9 ? '9+' : unread}</Text></View>}
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={s.page}>
          <Pressable onPress={close}><Text style={s.back}>‹ {t('common.back')}</Text></Pressable>
          <Text style={s.h}>{t('nt.title')}</Text>
          {(failed || !rows.length) && <Text style={s.empty}>{t(failed ? 'nt.unavailable' : 'nt.none')}</Text>}
          {rows.map((n) => (
            <View key={n.id} style={[s.row, !n.read_at && s.new]}>
              <View style={[s.tone, { backgroundColor: n.tone === 'bad' ? colors.red : n.tone === 'warn' ? colors.warn : n.tone === 'good' ? colors.okSoft : colors.tint }]}>
                <Icon name={/license/.test(n.kind) ? 'license' : 'missions'} size={18} color={n.tone === 'bad' ? colors.white : colors.deep} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.text, !n.read_at && { fontWeight: '700' }]}>{text(n)}</Text>
                {!!n.params.reason && <Text style={s.small}>{n.params.reason}</Text>}
                <Text style={s.small}>{new Date(n.created_at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      </Modal>
    </>
  )
}

const s = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center', marginEnd: 10 },
  badge: { position: 'absolute', top: -5, right: -5, minWidth: 21, height: 21, borderRadius: 11, paddingHorizontal: 5, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' },
  badgeT: { color: colors.white, fontSize: 11, fontWeight: '800' },
  page: { padding: 16, gap: 10, paddingBottom: 40, paddingTop: (Platform.OS === 'android' ? StatusBar.currentHeight ?? 24 : 48) + 8 },
  back: { color: colors.em, fontWeight: '700', fontSize: 16 },
  h: { fontSize: 24, fontWeight: '800', color: colors.ink },
  empty: { color: colors.mut, fontSize: 15, paddingVertical: 20 },
  row: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 14, borderWidth: 2, borderColor: colors.line },
  new: { backgroundColor: colors.soft, borderColor: colors.em },
  tone: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 15, color: colors.ink }, small: { fontSize: 13, color: colors.mut, marginTop: 2 },
})
