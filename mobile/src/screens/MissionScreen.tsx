import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Modal, Platform, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import * as Location from 'expo-location'
import SignatureScreen, { type SignatureViewRef } from 'react-native-signature-canvas'
import { decode } from 'base64-arraybuffer'
import { supabase } from '../supabase'
import { getTrip, saveTrip, sendPosition, startTracking, stopTracking, type Trip } from '../location'
import { locale } from '../i18n'
import { colors, ui } from '../theme'
import LangPicker from '../LangPicker'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import MissionDocs from '../components/MissionDocs'
import NavSheet, { type Place } from '../components/NavSheet'
import NotificationBell from '../components/NotificationBell'
import PermissionSheet, { type PermStep } from '../components/PermissionSheet'

type Status = 'planned' | 'en_route' | 'paused' | 'delivered' | 'cancelled'
interface Mission {
  id: string; ref: string; origin: string; destination: string; cargo: string | null; quantity: string | null; exit_controls?: string[] | null; seal_number?: string | null; cancel_reason?: string | null
  origin_lat: number | null; origin_lng: number | null; dest_lat: number | null; dest_lng: number | null
  status: Status; vehicle_id: string | null; company_id: string; planned_at: string; delivered_at: string | null
  clients: { name: string } | null
}
interface Me { id: string; full_name: string; company_id: string; default_vehicle_id: string | null }
const COLS = 'id, ref, origin, destination, cargo, quantity, exit_controls, seal_number, cancel_reason, origin_lat, origin_lng, dest_lat, dest_lng, status, vehicle_id, company_id, planned_at, delivered_at, clients(name)'
// \u2068…\u2069 : en arabe, la date ne se mélange pas à la référence voisine
const fmt = (d: string | null) => (d ? `\u2068${new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}\u2069` : '—')

export default function MissionScreen() {
  const { t } = useTranslation()
  const [tab, setTab] = useState<'now' | 'history'>('now')
  const [me, setMe] = useState<Me | null>(null)
  const [mission, setMission] = useState<Mission | null>(null)
  const [upcoming, setUpcoming] = useState<Mission[]>([])
  const [history, setHistory] = useState<Mission[]>([])
  const [detail, setDetail] = useState<Mission | null>(null)
  const [trip, setTrip] = useState<Trip | null>(null)
  const [speed, setSpeed] = useState<number | null>(null)
  const [signing, setSigning] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notDriver, setNotDriver] = useState(false)
  const [perm, setPerm] = useState<PermStep | null>(null)
  const [nav, setNav] = useState<Place | null>(null)
  const sigRef = useRef<SignatureViewRef>(null)
  const lastSent = useRef(0)

  const load = useCallback(async () => {
    setLoading(true)
    const { data: user } = await supabase.auth.getUser()
    const { data: prof } = await supabase.from('profiles').select('role, active').eq('id', user.user?.id ?? '').maybeSingle()
    if (!prof || prof.role !== 'driver' || !prof.active) { setNotDriver(true); setLoading(false); return }
    const { data: drv } = await supabase.from('drivers').select('id, full_name, company_id, default_vehicle_id').eq('user_id', user.user?.id ?? '').maybeSingle()
    setMe(drv as Me | null)
    let openRes: Mission[] | null = null // reste nul si le réseau manque : on ne coupe pas le suivi
    if (drv) {
      const [{ data: open }, { data: past }] = await Promise.all([
        supabase.from('missions').select(COLS).eq('driver_id', drv.id).in('status', ['en_route', 'paused', 'planned']).order('planned_at'),
        supabase.from('missions').select(COLS).eq('driver_id', drv.id).in('status', ['delivered', 'cancelled']).order('planned_at', { ascending: false }).limit(60),
      ])
      const list = (open ?? []) as unknown as Mission[]
      if (open) openRes = list
      const current = list.find((m) => m.status !== 'planned') ?? list[0] ?? null
      setMission(current); setUpcoming(list.filter((m) => m.id !== current?.id))
      setHistory((past ?? []) as unknown as Mission[])
    }
    // Mission annulée, terminée ou confiée à un autre depuis le bureau : le partage de position s'arrête
    let tr = await getTrip()
    if (tr && drv && openRes && !openRes.some((m) => m.id === tr!.missionId)) { await stopTracking().catch(() => {}); await saveTrip(null); tr = null }
    setTrip(tr)
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  // Pendant que l'app est ouverte : vitesse affichée, et envoi des positions en mode « écran allumé »
  useEffect(() => {
    if (!trip) return
    let sub: Location.LocationSubscription | null = null
    Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 4000, distanceInterval: 15 }, (l) => {
      setSpeed(l.coords.speed != null && l.coords.speed >= 0 ? Math.round(l.coords.speed * 3.6) : null)
      if (trip.mode === 'fg' && l.timestamp - lastSent.current > 5000) { lastSent.current = l.timestamp; sendPosition(l, trip).catch(() => {}) }
    }).then((s) => { sub = s }).catch(() => {})
    return () => sub?.remove()
  }, [trip])

  const setStatus = (id: string, status: Status) => supabase.from('missions').update({ status }).eq('id', id)

  const launch = async (mode: 'full' | 'fg') => {
    if (!mission || !me) return
    const tr: Trip = { missionId: mission.id, vehicleId: mission.vehicle_id ?? me.default_vehicle_id ?? '', driverId: me.id, companyId: me.company_id, mode }
    if (!tr.vehicleId) { Alert.alert('TUFU', t('driver.noVehicle')); return }
    const { error } = await setStatus(mission.id, 'en_route')
    if (error) { Alert.alert('TUFU', t(/mission_closed/.test(error.message) ? 'err.mission_closed' : 'err.network')); load(); return }
    await saveTrip(tr)
    try { await startTracking() } catch { tr.mode = 'fg'; await saveTrip(tr) }   // sans « Toujours autoriser » : suivi écran allumé
    try { await sendPosition(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), tr) } catch { /* réessayé au prochain point */ }
    setTrip(tr)
    load()
  }

  // Démarrer : explication d'abord, sauf si tout est déjà autorisé
  const start = async () => {
    const fg = await Location.getForegroundPermissionsAsync()
    const bg = await Location.getBackgroundPermissionsAsync()
    if (fg.status === 'granted' && bg.status === 'granted') return launch('full')
    setPerm(fg.status === 'granted' ? 'background' : fg.canAskAgain === false ? 'blocked' : 'intro')
  }
  const afterIntro = async () => {
    const fg = await Location.requestForegroundPermissionsAsync()
    if (fg.status !== 'granted') { setPerm('blocked'); return }
    const bg = await Location.requestBackgroundPermissionsAsync()
    if (bg.status !== 'granted') { setPerm('background'); return }
    setPerm(null); launch('full')
  }
  const recheck = useCallback(async () => {
    const fg = await Location.getForegroundPermissionsAsync()
    if (fg.status !== 'granted') return
    const bg = await Location.getBackgroundPermissionsAsync()
    if (bg.status === 'granted') { setPerm(null); launch('full') } else setPerm('background')
  }, [mission, me]) // eslint-disable-line react-hooks/exhaustive-deps

  const togglePause = async () => {
    if (!trip || !mission) return
    const tr = { ...trip, paused: !trip.paused }
    const { error } = await setStatus(mission.id, tr.paused ? 'paused' : 'en_route')
    if (error) { Alert.alert('TUFU', t('err.network')); return }
    await saveTrip(tr)
    setTrip(tr); load()
  }

  const onSignature = async (dataUrl: string) => {
    if (!mission || !me) return
    const path = `${me.company_id}/${mission.id}.png`
    const up = await supabase.storage.from('signatures').upload(path, decode(dataUrl.replace(/^data:image\/\w+;base64,/, '')), { contentType: 'image/png', upsert: true })
    const { error } = up.error ? up : await supabase.from('missions').update({ status: 'delivered', signature_path: path }).eq('id', mission.id)
    // Rien n'est perdu : la signature reste à l'écran et le chauffeur peut réessayer
    if (error) { Alert.alert('TUFU', t('driver.notSaved')); return }
    await stopTracking(); await saveTrip(null)
    setTrip(null); setSigning(false)
    Alert.alert('TUFU', t('driver.done'))
    load()
  }

  const sharing = !!trip && trip.missionId === mission?.id
  const live = sharing && !trip?.paused

  const Route = ({ m }: { m: Mission }) => (
    <View style={s.route}>
      <Pressable style={s.stop} onPress={() => setNav({ lat: m.origin_lat, lng: m.origin_lng, label: m.origin, title: t('route.pickup') })}>
        <View style={[s.pin, { backgroundColor: colors.ink }]} />
        <View style={{ flex: 1 }}><Text style={s.small}>{t('route.pickup')}</Text><Text style={s.place}>{m.origin}</Text></View>
        <Text style={s.go}>{t('route.go')} ›</Text>
      </Pressable>
      <View style={s.line} />
      <Pressable style={s.stop} onPress={() => setNav({ lat: m.dest_lat, lng: m.dest_lng, label: m.destination, title: t('route.dropoff') })}>
        <View style={[s.pin, { backgroundColor: colors.em }]} />
        <View style={{ flex: 1 }}><Text style={s.small}>{t('route.dropoff')}</Text><Text style={s.place}>{m.destination}</Text></View>
        <Text style={s.go}>{t('route.go')} ›</Text>
      </Pressable>
    </View>
  )

  if (notDriver) return (
    <View style={{ flex: 1, padding: 20, justifyContent: 'center', gap: 16 }}>
      <Logo />
      <View style={s.card}><Text style={s.p}>{t('role.notDriver')}</Text></View>
      <Pressable style={ui.btn} onPress={() => supabase.auth.signOut()}><Text style={ui.btnText}>{t('auth.logout')}</Text></Pressable>
    </View>
  )

  return (
    <View style={{ flex: 1 }}>
      <View style={s.head}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}><Logo /></View>
          <NotificationBell onNew={load} />
          <Pressable style={s.out} accessibilityRole="button" accessibilityLabel={t('auth.logout')} onPress={() => Alert.alert('TUFU', t('auth.logoutConfirm'), [{ text: t('common.cancel') }, { text: t('auth.logout'), onPress: async () => { await stopTracking().catch(() => {}); await saveTrip(null); supabase.auth.signOut() } }])}><Icon name="logout" color={colors.white} /></Pressable>
        </View>
        <Text style={s.name}>{me?.full_name ?? ''}</Text>
        <LangPicker />
        <View style={s.tabs}>
          {(['now', 'history'] as const).map((k) => (
            <Pressable key={k} onPress={() => setTab(k)} style={[s.tab, tab === k && s.tabOn]}><Text style={[s.tabT, tab === k && { color: colors.white }]}>{t(`driver.tab.${k}`)}{k === 'history' && history.length ? ` (${history.length})` : ''}</Text></Pressable>
          ))}
        </View>
      </View>

      <ScrollView style={s.body} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {tab === 'now' ? (
          !mission ? <View style={s.card}><Text style={s.h}>{t('driver.noMission')}</Text></View> : (
            <>
              <View style={s.card}>
                <Text style={s.small}>{t('driver.myMission')} · {mission.ref} · {fmt(mission.planned_at)}</Text>
                <Text style={s.h}>{mission.origin} → {mission.destination}</Text>
                <Text style={s.p}>{[mission.clients?.name, mission.cargo, mission.quantity].filter(Boolean).join(' · ')}</Text>
                {!!mission.exit_controls?.length && <Text style={s.exit}>{t('exit.title')} : {mission.exit_controls.map((x) => t(`exit.${x}`) + (x === 'sealed' && mission.seal_number ? ` (${t('exit.sealNo')} ${mission.seal_number})` : '')).join(' · ')}</Text>}
                <Text style={[s.chip, mission.status === 'en_route' && { backgroundColor: colors.okSoft, color: colors.ok }]}>{t(`status.${mission.status}`)}</Text>
              </View>
              <Route m={mission} />

              <View style={[s.share, live && s.shareOn]}>
                <View style={[s.dot, live && { backgroundColor: colors.white }]} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.shareT, live && { color: colors.white }]}>{live ? t('driver.sharing') : t('driver.notSharing')}</Text>
                  {live && trip?.mode === 'fg' && <Text style={{ color: colors.white, fontSize: 12 }}>{t('driver.fgMode')}</Text>}
                </View>
                {sharing && <Text style={[s.speed, live && { color: colors.white }]}>{speed ?? 0} km/h</Text>}
              </View>

              {!sharing ? (
                <Pressable style={[ui.btn, ui.btnEm]} onPress={start}><Text style={ui.btnText}>{t('driver.start')}</Text></Pressable>
              ) : (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable style={[ui.btn, ui.btnSoft, { flex: 1 }]} onPress={togglePause}><Text style={[ui.btnText, ui.btnTextDark]}>{trip?.paused ? t('driver.resume') : t('driver.pause')}</Text></Pressable>
                  <Pressable style={[ui.btn, { flex: 1 }]} onPress={() => setSigning(true)}><Text style={ui.btnText}>{t('driver.deliver')}</Text></Pressable>
                </View>
              )}

              {me && <MissionDocs missionId={mission.id} companyId={me.company_id} driverId={me.id} />}

              {upcoming.length > 0 && <Text style={s.section}>{t('driver.upcoming')}</Text>}
              {upcoming.map((m) => (
                <Pressable key={m.id} style={s.row} onPress={() => setDetail(m)}>
                  <View style={{ flex: 1 }}><Text style={s.place}>{m.origin} → {m.destination}</Text><Text style={s.small}>{m.ref} · {fmt(m.planned_at)}</Text></View>
                  <Text style={s.go}>›</Text>
                </Pressable>
              ))}
            </>
          )
        ) : (
          <>
            {!history.length && <View style={s.card}><Text style={s.p}>{t('driver.noHistory')}</Text></View>}
            {history.map((m) => (
              <Pressable key={m.id} style={s.row} onPress={() => setDetail(m)}>
                <View style={{ flex: 1 }}>
                  <Text style={s.place}>{m.origin} → {m.destination}</Text>
                  <Text style={s.small}>{m.ref} · {fmt(m.delivered_at ?? m.planned_at)}{m.clients?.name ? ` · ${m.clients.name}` : ''}</Text>
                </View>
                <Text style={[s.chip, { marginTop: 0 }, m.status === 'delivered' ? { backgroundColor: colors.ink, color: colors.white } : { backgroundColor: colors.red, color: colors.white }]}>{t(`status.${m.status}`)}</Text>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>

      {/* Détail d'une mission (historique ou à venir) : itinéraire et documents */}
      <Modal visible={!!detail} animationType="slide" onRequestClose={() => setDetail(null)}>
        {detail && (
          <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 12, paddingTop: (Platform.OS === 'android' ? StatusBar.currentHeight ?? 24 : 48) + 8 }}>
            <Pressable onPress={() => setDetail(null)}><Text style={s.back}>‹ {t('common.back')}</Text></Pressable>
            <View style={s.card}>
              <Text style={s.small}>{detail.ref} · {fmt(detail.delivered_at ?? detail.planned_at)}</Text>
              <Text style={s.h}>{detail.origin} → {detail.destination}</Text>
              <Text style={s.p}>{[detail.clients?.name, detail.cargo, detail.quantity].filter(Boolean).join(' · ')}</Text>
              {!!detail.exit_controls?.length && <Text style={s.exit}>{t('exit.title')} : {detail.exit_controls.map((x) => t(`exit.${x}`) + (x === 'sealed' && detail.seal_number ? ` (${t('exit.sealNo')} ${detail.seal_number})` : '')).join(' · ')}</Text>}
              {detail.status === 'cancelled' && !!detail.cancel_reason && <Text style={s.p}>{t('cancel.reason')} : {detail.cancel_reason}</Text>}
              <Text style={s.chip}>{t(`status.${detail.status}`)}</Text>
            </View>
            <Route m={detail} />
            {me && <MissionDocs missionId={detail.id} companyId={me.company_id} driverId={me.id} />}
          </ScrollView>
        )}
        <NavSheet place={nav} onClose={() => setNav(null)} />
      </Modal>

      <Modal visible={signing} animationType="slide" onRequestClose={() => setSigning(false)}>
        <View style={{ flex: 1, padding: 16, gap: 12, backgroundColor: colors.white, paddingTop: (Platform.OS === 'android' ? StatusBar.currentHeight ?? 24 : 48) + 8 }}>
          <Text style={s.h}>{t('driver.sign')}</Text>
          <View style={{ flex: 1, borderWidth: 2, borderColor: colors.line, borderRadius: 12, overflow: 'hidden' }}>
            <SignatureScreen ref={sigRef} onOK={onSignature} webStyle=".m-signature-pad--footer{display:none}" />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable style={[ui.btn, ui.btnSoft, { flex: 1 }]} onPress={() => sigRef.current?.clearSignature()}><Text style={[ui.btnText, ui.btnTextDark]}>{t('driver.clear')}</Text></Pressable>
            <Pressable style={[ui.btn, ui.btnEm, { flex: 1 }]} onPress={() => sigRef.current?.readSignature()}><Text style={ui.btnText}>{t('driver.confirm')}</Text></Pressable>
          </View>
        </View>
      </Modal>

      {!detail && <NavSheet place={nav} onClose={() => setNav(null)} />}
      <PermissionSheet step={perm} onContinue={afterIntro} onForegroundOnly={() => { setPerm(null); launch('fg') }} onClose={() => setPerm(null)} onReturn={recheck} />
    </View>
  )
}

const s = StyleSheet.create({
  head: { backgroundColor: colors.deep, padding: 16, paddingTop: (Platform.OS === 'android' ? StatusBar.currentHeight ?? 24 : 0) + 12, gap: 8 },
  out: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, fontWeight: '600', color: colors.white },
  tabs: { flexDirection: 'row', gap: 8, marginTop: 4 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)' },
  tabOn: { backgroundColor: colors.em }, tabT: { fontWeight: '700', color: colors.white },
  body: { flex: 1, backgroundColor: colors.white },
  card: { backgroundColor: colors.tint, borderRadius: 18, padding: 16, gap: 4 },
  small: { fontSize: 13, color: colors.mut },
  h: { fontSize: 24, fontWeight: '800', color: colors.ink },
  p: { fontSize: 15, color: colors.ink },
  exit: { marginTop: 6, fontWeight: '700', color: colors.ink },
  chip: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, backgroundColor: colors.soft, fontWeight: '700', overflow: 'hidden', color: colors.ink },
  route: { backgroundColor: colors.soft, borderRadius: 18, padding: 6 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 12 },
  pin: { width: 14, height: 14, borderRadius: 7 },
  line: { width: 2, height: 14, backgroundColor: '#b9c8ea', marginStart: 16 },
  place: { fontSize: 17, fontWeight: '700', color: colors.ink },
  go: { color: colors.em, fontWeight: '800', fontSize: 15 },
  share: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.soft },
  shareOn: { backgroundColor: colors.red },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink },
  shareT: { fontWeight: '700', fontSize: 15, color: colors.ink },
  speed: { fontWeight: '800', fontSize: 16, color: colors.ink },
  section: { fontSize: 16, fontWeight: '800', color: colors.ink, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, borderWidth: 2, borderColor: colors.line },
  back: { color: colors.em, fontWeight: '700', fontSize: 16 },
})
