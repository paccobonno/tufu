import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import * as Location from 'expo-location'
import SignatureScreen, { type SignatureViewRef } from 'react-native-signature-canvas'
import { decode } from 'base64-arraybuffer'
import { supabase } from '../supabase'
import { askPermissions, getTrip, saveTrip, sendPosition, startTracking, stopTracking, type Trip } from '../location'
import { colors, ui } from '../theme'
import LangPicker from '../LangPicker'

interface Mission {
  id: string; ref: string; origin: string; destination: string; cargo: string | null; quantity: string | null
  status: 'planned' | 'en_route' | 'paused' | 'delivered' | 'cancelled'; vehicle_id: string | null; company_id: string
  clients: { name: string } | null
}
interface Me { id: string; full_name: string; company_id: string; default_vehicle_id: string | null }

export default function MissionScreen() {
  const { t } = useTranslation()
  const [me, setMe] = useState<Me | null>(null)
  const [mission, setMission] = useState<Mission | null>(null)
  const [trip, setTrip] = useState<Trip | null>(null)
  const [speed, setSpeed] = useState<number | null>(null)
  const [signing, setSigning] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notDriver, setNotDriver] = useState(false)
  const sigRef = useRef<SignatureViewRef>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { data: user } = await supabase.auth.getUser()
    const { data: prof } = await supabase.from('profiles').select('role, active').eq('id', user.user?.id ?? '').maybeSingle()
    if (!prof || prof.role !== 'driver' || !prof.active) { setNotDriver(true); setLoading(false); return }
    const { data: drv } = await supabase.from('drivers').select('id, full_name, company_id, default_vehicle_id').eq('user_id', user.user?.id ?? '').maybeSingle()
    setMe(drv as Me | null)
    if (drv) {
      const { data } = await supabase.from('missions').select('id, ref, origin, destination, cargo, quantity, status, vehicle_id, company_id, clients(name)')
        .eq('driver_id', drv.id).in('status', ['en_route', 'paused', 'planned']).order('planned_at')
      // une mission déjà démarrée passe avant les missions planifiées
      const list = (data ?? []) as unknown as Mission[]
      setMission(list.find((m) => m.status !== 'planned') ?? list[0] ?? null)
    }
    setTrip(await getTrip())
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  // Vitesse affichée à l'écran pendant que l'app est ouverte
  useEffect(() => {
    if (!trip) return
    let sub: Location.LocationSubscription | null = null
    Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 3000 }, (l) => {
      setSpeed(l.coords.speed != null && l.coords.speed >= 0 ? Math.round(l.coords.speed * 3.6) : null)
    }).then((s) => { sub = s })
    return () => sub?.remove()
  }, [trip])

  const setStatus = (status: Mission['status']) => supabase.from('missions').update({ status }).eq('id', mission!.id)

  const start = async () => {
    if (!mission || !me) return
    const ok = await askPermissions()
    if (!ok) {
      Alert.alert(t('driver.permTitle'), t('driver.permDenied'), [{ text: 'OK' }, { text: '⚙', onPress: () => Linking.openSettings() }])
      return
    }
    const tr: Trip = { missionId: mission.id, vehicleId: mission.vehicle_id ?? me.default_vehicle_id ?? '', driverId: me.id, companyId: me.company_id }
    if (!tr.vehicleId) return
    await saveTrip(tr)
    await setStatus('en_route')
    await startTracking()
    const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
    await sendPosition(now, tr)       // première position immédiate
    setTrip(tr)
    load()
  }

  const togglePause = async () => {
    if (!trip) return
    const tr = { ...trip, paused: !trip.paused }
    await saveTrip(tr)
    await setStatus(tr.paused ? 'paused' : 'en_route')
    setTrip(tr)
    load()
  }

  const onSignature = async (dataUrl: string) => {
    if (!mission || !me) return
    const path = `${me.company_id}/${mission.id}.png`
    await supabase.storage.from('signatures').upload(path, decode(dataUrl.replace(/^data:image\/\w+;base64,/, '')), { contentType: 'image/png', upsert: true })
    await supabase.from('missions').update({ status: 'delivered', signature_path: path }).eq('id', mission.id)
    await stopTracking()
    await saveTrip(null)
    setTrip(null); setSigning(false)
    Alert.alert('TUFU', t('driver.done'))
    load()
  }

  const sharing = !!trip && trip.missionId === mission?.id

  if (notDriver) return (
    <View style={{ flex: 1, padding: 20, justifyContent: 'center', gap: 16 }}>
      <Text style={s.logo}>TUFU</Text>
      <View style={s.card}><Text style={s.p}>{t('role.notDriver')}</Text></View>
      <Pressable style={ui.btn} onPress={() => supabase.auth.signOut()}><Text style={ui.btnText}>{t('auth.logout')}</Text></Pressable>
    </View>
  )

  return (
    <View style={{ flex: 1 }}>
      <View style={s.head}>
        <Text style={s.logo}>TUFU</Text>
        <Text style={s.name}>{me?.full_name ?? ''}</Text>
        <LangPicker />
      </View>
      <ScrollView style={s.body} contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {!mission ? (
          <View style={s.card}><Text style={s.h}>{t('driver.noMission')}</Text></View>
        ) : (
          <>
            <View style={s.card}>
              <Text style={s.small}>{t('driver.myMission')} · {mission.ref}</Text>
              <Text style={s.h}>{mission.origin} → {mission.destination}</Text>
              <Text style={s.p}>{[mission.clients?.name, mission.cargo, mission.quantity].filter(Boolean).join(' · ')}</Text>
              <Text style={[s.chip, mission.status === 'en_route' && { backgroundColor: colors.em }]}>{t(`status.${mission.status}`)}</Text>
            </View>

            <View style={[s.share, sharing && !trip?.paused && s.shareOn]}>
              <View style={[s.dot, sharing && !trip?.paused && { backgroundColor: colors.white }]} />
              <Text style={[s.shareT, sharing && !trip?.paused && { color: colors.white }]}>{sharing && !trip?.paused ? t('driver.sharing') : t('driver.notSharing')}</Text>
              {sharing && <Text style={[s.speed, !trip?.paused && { color: colors.white }]}>{speed ?? 0} km/h</Text>}
            </View>

            {!sharing ? (
              <Pressable style={[ui.btn, ui.btnEm]} onPress={start}><Text style={[ui.btnText, ui.btnTextDark]}>{t('driver.start')}</Text></Pressable>
            ) : (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable style={[ui.btn, ui.btnSoft, { flex: 1 }]} onPress={togglePause}><Text style={[ui.btnText, ui.btnTextDark]}>{trip?.paused ? t('driver.resume') : t('driver.pause')}</Text></Pressable>
                <Pressable style={[ui.btn, { flex: 1 }]} onPress={() => setSigning(true)}><Text style={ui.btnText}>{t('driver.deliver')}</Text></Pressable>
              </View>
            )}
            <Text style={s.small}>{t('driver.permBody')}</Text>
          </>
        )}
      </ScrollView>

      <Modal visible={signing} animationType="slide" onRequestClose={() => setSigning(false)}>
        <View style={{ flex: 1, padding: 16, gap: 12, backgroundColor: colors.white }}>
          <Text style={s.h}>{t('driver.sign')}</Text>
          <View style={{ flex: 1, borderWidth: 2, borderColor: '#e1e8e4', borderRadius: 12, overflow: 'hidden' }}>
            <SignatureScreen ref={sigRef} onOK={onSignature} webStyle=".m-signature-pad--footer{display:none}" />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable style={[ui.btn, ui.btnSoft, { flex: 1 }]} onPress={() => sigRef.current?.clearSignature()}><Text style={[ui.btnText, ui.btnTextDark]}>{t('driver.clear')}</Text></Pressable>
            <Pressable style={[ui.btn, ui.btnEm, { flex: 1 }]} onPress={() => sigRef.current?.readSignature()}><Text style={[ui.btnText, ui.btnTextDark]}>{t('driver.confirm')}</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const s = StyleSheet.create({
  head: { backgroundColor: colors.em, padding: 16, gap: 8 },
  logo: { fontSize: 28, fontWeight: '800', color: colors.deep },
  name: { fontSize: 16, fontWeight: '600', color: colors.deep },
  body: { flex: 1, backgroundColor: colors.white },
  card: { backgroundColor: colors.pink, borderRadius: 18, padding: 16, gap: 4 },
  small: { fontSize: 13, color: colors.mut },
  h: { fontSize: 24, fontWeight: '800', color: colors.ink },
  p: { fontSize: 15, color: colors.ink },
  chip: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, backgroundColor: colors.soft, fontWeight: '700', overflow: 'hidden', color: colors.ink },
  share: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.soft },
  shareOn: { backgroundColor: colors.red },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink },
  shareT: { fontWeight: '700', fontSize: 15, flex: 1, color: colors.ink },
  speed: { fontWeight: '800', fontSize: 16, color: colors.ink },
})
