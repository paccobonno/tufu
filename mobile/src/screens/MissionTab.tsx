import { useCallback, useState } from 'react'
import { Linking, RefreshControl, ScrollView, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import * as Location from 'expo-location'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { dateLocale, locale } from '../i18n'
import { fmtDay, trip } from '../format'
import { night, useTheme } from '../theme'
import { progress, type Driver, type Mission } from '../driver'
import { Btn, Card, Empty, Pulse, Row, T, Tap, Title, useToast } from '../ui'
import Deliver from '../components/Deliver'
import Icon, { type IconName } from '../components/Icon'
import Logo from '../components/Logo'
import MissionDocs from '../components/MissionDocs'
import NavSheet, { type Place } from '../components/NavSheet'
import PermissionSheet, { type PermStep } from '../components/PermissionSheet'
import RouteLine from '../components/RouteLine'

const num = (n: number) => Math.round(n).toLocaleString(locale())

export function StopsCard({ m, onNavigate }: { m: Mission; onNavigate: (p: Place) => void }) {
  const { t } = useTranslation(), { c } = useTheme()
  const stop = (k: 'pickup' | 'dropoff', label: string, lat: number | null, lng: number | null) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58 }}>
      <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 4, borderColor: k === 'pickup' ? c.em : night.orange, backgroundColor: c.card }} />
      <View style={{ flex: 1 }}><T size={13} mut>{t(`route.${k}`)}</T><T w={600} size={17}>{label}</T></View>
      <Tap onPress={() => onNavigate({ lat, lng, label, title: t(`route.${k}`) })} label={`${t('route.go')} : ${label}`} style={{ width: 48, height: 48, borderRadius: 17, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}><Icon name="navigate" size={20} color={c.emText} /></Tap>
    </View>
  )
  return (
    <Card>
      {stop('pickup', m.origin, m.origin_lat, m.origin_lng)}
      <View style={{ width: 2, height: 20, marginStart: 7, marginVertical: -8, backgroundColor: c.line }} />
      {stop('dropoff', m.destination, m.dest_lat, m.dest_lng)}
    </Card>
  )
}

export function LoadCard({ m, client }: { m: Mission; client?: string }) {
  const { t } = useTranslation()
  const rows: [IconName, string, string][] = []
  if (client) rows.push(['client', t('f.client'), client])
  if (m.cargo || m.quantity) rows.push(['box', t('drv.goods'), [m.cargo, m.quantity].filter(Boolean).map((x) => `\u2068${x}\u2069`).join(' · ')])
  if (m.exit_controls?.length) rows.push([m.exit_controls.includes('weighing') && m.exit_controls.length === 1 ? 'scale' : 'seal', t('exit.title'), m.exit_controls.map((x) => t(`exit.${x}`)).join(' · ')])
  if (m.seal_number) rows.push(['lock', t('exit.sealNo'), m.seal_number])
  return rows.length ? <Card style={{ paddingVertical: 5 }}>{rows.map(([i, l, v], k) => <Row key={l} icon={i} label={l} value={v} last={k === rows.length - 1} />)}</Card> : null
}

export default function MissionTab({ d }: { d: Driver }) {
  const { t } = useTranslation(), { c } = useTheme(), toast = useToast(), inset = useSafeAreaInsets()
  const [perm, setPerm] = useState<PermStep | null>(null), [nav, setNav] = useState<Place | null>(null)
  const [signing, setSigning] = useState<Mission | null>(null), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false)
  const m = d.missions[0], next = d.missions.find((x) => x.id !== (signing ?? m)?.id && x.status === 'planned')
  const sharing = !!m && d.trip?.missionId === m.id, live = sharing && !d.trip?.paused, client = m && d.ctx?.clients[m.id]
  const plate = d.vehicles.find((v) => v.id === (m?.vehicle_id ?? d.me?.default_vehicle_id))?.plate
  const p = m ? progress(m, sharing ? d.here : null) : null

  const go = async (mode: 'full' | 'fg') => { if (!m) return; setBusy(true); const e = await d.launch(m, mode); setBusy(false); if (e) toast(t(e)) }
  // Démarrer : explication d'abord, sauf si tout est déjà autorisé
  const start = async () => {
    const fg = await Location.getForegroundPermissionsAsync(), bg = await Location.getBackgroundPermissionsAsync()
    if (fg.status === 'granted' && bg.status === 'granted') return go('full')
    setPerm(fg.status === 'granted' ? 'background' : fg.canAskAgain === false ? 'blocked' : 'intro')
  }
  const afterIntro = async () => {
    const fg = await Location.requestForegroundPermissionsAsync()
    if (fg.status !== 'granted') { setPerm('blocked'); return }
    const bg = await Location.requestBackgroundPermissionsAsync()
    if (bg.status !== 'granted') { setPerm('background'); return }
    setPerm(null); go('full')
  }
  const recheck = useCallback(async () => {
    const fg = await Location.getForegroundPermissionsAsync()
    if (fg.status !== 'granted') return
    const bg = await Location.getBackgroundPermissionsAsync()
    if (bg.status === 'granted') { setPerm(null); go('full') } else setPerm('background')
  }, [m, d.me]) // eslint-disable-line react-hooks/exhaustive-deps
  const pause = async () => { setBusy(true); const e = await d.togglePause(); setBusy(false); if (e) toast(t(e)) }
  const onAsked = useCallback(() => setAsk(false), [])
  const eta = p?.minutes != null && live ? new Date(Date.now() + p.minutes * 60e3).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' }) : null

  const stat = (value: string, label: string) => <View style={{ flex: 1, gap: 1 }}><T w={700} size={20} color="#fff" numberOfLines={1} adjustsFontSizeToFit>{value}</T><T size={13} color={night.mut} numberOfLines={2}>{label}</T></View>
  const tile = (icon: IconName, label: string, onPress: () => void) => (
    <Tap onPress={onPress} style={{ flex: 1, minHeight: 92, borderRadius: 22, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 6, paddingVertical: 12 }}>
      <Icon name={icon} size={24} color={c.emText} /><T w={600} size={13.5} center numberOfLines={2}>{label}</T>
    </Tap>
  )
  const heading = m && (m.status === 'planned' ? { lat: m.origin_lat, lng: m.origin_lng, label: m.origin, title: t('route.pickup') } : { lat: m.dest_lat, lng: m.dest_lng, label: m.destination, title: t('route.dropoff') })

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView key={m?.id} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 26 }} refreshControl={<RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} tintColor="#fff" progressViewOffset={inset.top} />}>
        <View style={{ backgroundColor: night.bg, paddingTop: inset.top + 14, paddingHorizontal: 20, paddingBottom: 48, gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
            <Logo size={38} name={false} />
            <View style={{ flex: 1 }}><T size={13.5} color={night.mut}>{t('drv.hello')}</T><T w={700} size={18} color="#fff" numberOfLines={1}>{d.me?.full_name ?? ''}</T></View>
            {plate && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: night.raised, borderRadius: 14, paddingHorizontal: 12, minHeight: 40 }}><Icon name="truck" size={18} color="#fff" /><T w={600} size={14} color="#fff" style={{ writingDirection: 'ltr' }}>{plate}</T></View>}
          </View>
          {m && p ? <>
            <View style={{ gap: 5 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                {live ? <Pulse color={night.green} /> : <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: m.status === 'paused' ? night.orange : night.blue }} />}
                <T w={600} size={14.5} color={live ? night.green : m.status === 'paused' ? night.orange : '#bcd4ff'} style={{ flex: 1 }}>{live ? t('driver.sharing') : `${t(`status.${m.status}`)} · ${fmtDay(m.planned_at)}`}</T>
                <T size={13.5} color={night.mut}>{m.ref}</T>
              </View>
              <T w={700} size={29} color="#fff">{trip(m)}</T>
            </View>
            <RouteLine k={p.k} moving={sharing} />
            <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 1, borderColor: night.line, paddingTop: 14 }}>
              {sharing ? <>
                {stat(p.left != null ? `\u2068${num(p.left)} km\u2069` : '—', t('drv.left'))}{stat(eta ?? '—', t('drv.eta'))}{stat(`\u2068${d.trip?.paused ? 0 : d.here?.speed ?? 0} km/h\u2069`, t('drv.speed'))}
              </> : <>{stat(p.total != null ? `\u2068${num(p.total)} km\u2069` : '—', t('drv.distance'))}{stat(m.quantity ? `\u2068${m.quantity}\u2069` : '—', t('drv.load'))}{stat(m.planned_at ? new Date(m.planned_at).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' }) : '—', t('drv.departure'))}</>}
            </View>
            {live && d.trip?.mode === 'fg' && <View style={{ flexDirection: 'row', gap: 10, backgroundColor: 'rgba(251,161,24,0.16)', borderRadius: 16, padding: 13 }}><Icon name="phone2" size={19} color={night.orange} /><T size={14} color="#ffe2b5" style={{ flex: 1 }}>{t('driver.fgMode')}</T></View>}
          </> : null}
        </View>

        <View style={{ marginTop: -26, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: c.bg, padding: 16, gap: 13 }}>
          {d.offline && !!d.me && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: c.warnBg, borderRadius: 17, padding: 13 }} accessibilityLiveRegion="polite"><Icon name="offline" size={20} color={c.warn} /><T w={500} size={14} color={c.warn} style={{ flex: 1 }}>{t('drv.offline')}</T></View>}
          {!m && d.offline && !d.me ? <><Empty icon="offline" title={t('drv.noNet')} text={t('drv.noNetText')} /><Btn title={t('drv.retry')} busy={d.refreshing} onPress={d.refresh} /></> : !m ? <><Empty icon="missions" title={t('driver.noMission')} text={t('drv.noMissionText')} />{d.ctx?.phone && <Btn title={t('drv.callOffice')} icon="call" kind="plain" onPress={() => { Linking.openURL(`tel:${d.ctx!.phone!.replace(/[^+\d]/g, '')}`).catch(() => toast(t('drv.cantOpen'))) }} />}</> : <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {tile('navigate', t('route.go'), () => setNav(heading!))}
              {tile('camera', t('drv.document'), () => setAsk(true))}
              {d.ctx?.phone && tile('call', t('drv.callOffice'), () => { Linking.openURL(`tel:${d.ctx!.phone!.replace(/[^+\d]/g, '')}`).catch(() => toast(t('drv.cantOpen'))) })}
            </View>
            <Title>{t('drv.route')}</Title><StopsCard m={m} onNavigate={setNav} />
            {(client || m.cargo || m.quantity || !!m.exit_controls?.length) && <><Title>{t('drv.goods')}</Title><LoadCard m={m} client={client} /></>}
            {d.me && <MissionDocs missionId={m.id} companyId={d.me.company_id} driverId={d.me.id} ask={ask} onAsked={onAsked} />}
          </>}
        </View>
      </ScrollView>

      {/* L'action principale reste sous le pouce, quelle que soit la position dans la page */}
      {m && <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line }}>
        {!sharing ? <Btn title={t(m.status === 'planned' ? 'driver.start' : 'drv.resumeSharing')} icon="play" busy={busy} onPress={start} style={{ flex: 1 }} /> : <>
          <Btn title={t(d.trip?.paused ? 'driver.resume' : 'driver.pause')} icon={d.trip?.paused ? 'play' : 'pause'} kind={d.trip?.paused ? 'main' : 'soft'} disabled={busy} onPress={pause} style={{ flex: 1 }} />
          <Btn title={t('drv.deliver')} icon="sign" kind={d.trip?.paused ? 'soft' : 'main'} disabled={busy} onPress={() => setSigning(m)} style={{ flex: 1.25 }} />
        </>}
      </View>}

      {signing && d.me && <Deliver open mission={signing} me={d.me} client={d.ctx?.clients[signing.id]} next={next} onClose={() => setSigning(null)} onDelivered={() => { setSigning(null); d.finish() }} />}
      <NavSheet place={nav} onClose={() => setNav(null)} />
      <PermissionSheet step={perm} onContinue={afterIntro} onForegroundOnly={() => { setPerm(null); go('fg') }} onClose={() => setPerm(null)} onReturn={recheck} />
    </View>
  )
}
