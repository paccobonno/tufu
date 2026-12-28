import { useState } from 'react'
import type { ReactNode } from 'react'
import { Linking, Modal, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import Constants from 'expo-constants'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { dateLocale, LANGS, setLanguage } from '../i18n'
import { night, THEMES, useTheme } from '../theme'
import type { Driver, Me, Mission, Notif, useNotifs } from '../driver'
import { Btn, Card, Chip, Empty, Row, Sheet, statusTone, T, Tap, Title, useToast } from '../ui'
import Icon, { type IconName } from '../components/Icon'
import MissionDocs from '../components/MissionDocs'
import NavSheet, { type Place } from '../components/NavSheet'
import { fmtDay, trip } from '../format'
import { LoadCard, StopsCard } from './MissionTab'

/** En-tête bleu nuit commun aux onglets. */
function Page({ title, d, children, right }: { title: string; d: Driver; children: ReactNode; right?: ReactNode }) {
  const { c } = useTheme(), inset = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ backgroundColor: night.bg, paddingTop: inset.top + 18, paddingHorizontal: 20, paddingBottom: 18, gap: 14 }}><T w={700} size={27} color="#fff">{title}</T>{right}</View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 30 }} refreshControl={<RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} />}>{children}</ScrollView>
    </View>
  )
}

export function TripsTab({ d }: { d: Driver }) {
  const { t } = useTranslation(), { c } = useTheme()
  const [k, setK] = useState<'next' | 'past'>('next'), [m, setM] = useState<Mission | null>(null)
  const list = k === 'next' ? d.missions : d.past
  return (
    <>
      <Page title={t('drv.trips')} d={d} right={
        <View style={{ flexDirection: 'row', backgroundColor: night.raised, borderRadius: 17, padding: 4 }}>
          {(['next', 'past'] as const).map((x) => <Tap key={x} role="tab" selected={k === x} onPress={() => setK(x)} style={{ flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: k === x ? '#fff' : 'transparent' }}><T w={600} size={14.5} color={k === x ? '#0b1a3c' : '#fff'}>{t(`drv.${x}`)} ({x === 'next' ? d.missions.length : d.past.length})</T></Tap>)}
        </View>}>
        {!list.length && <Empty icon="list" title={t(k === 'next' ? 'driver.noMission' : 'driver.noHistory')} />}
        {list.map((x) => (
          <Tap key={x.id} onPress={() => setM(x)} style={{ backgroundColor: c.card, borderRadius: 22, padding: 16, gap: 11 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Chip tone={statusTone[x.status]}>{t(`status.${x.status}`)}</Chip><T mut size={13.5}>{fmtDay(x.delivered_at ?? x.planned_at)}</T></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, gap: 2 }}><T w={700} size={18}>{trip(x)}</T><T mut size={14} numberOfLines={1}>{[x.ref, d.ctx?.clients[x.id]].filter(Boolean).join(' · ')}</T></View>
              <Forward />
            </View>
          </Tap>
        ))}
      </Page>
      <TripDetail m={m} d={d} onClose={() => setM(null)} />
    </>
  )
}
const Forward = () => { const { c } = useTheme(), { i18n } = useTranslation(); return <Icon name={i18n.language === 'ar' ? 'back' : 'next'} size={20} color={c.mut} /> }

function TripDetail({ m, d, onClose }: { m: Mission | null; d: Driver; onClose: () => void }) {
  const { t, i18n } = useTranslation(), { c } = useTheme(), inset = useSafeAreaInsets()
  const [nav, setNav] = useState<Place | null>(null)
  return (
    <Modal visible={!!m} animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {m && <View style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ backgroundColor: night.bg, paddingTop: inset.top + 12, paddingHorizontal: 18, paddingBottom: 20, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.back')} style={{ width: 48, height: 48, borderRadius: 17, backgroundColor: night.raised, alignItems: 'center', justifyContent: 'center' }}><Icon name={i18n.language === 'ar' ? 'next' : 'back'} color="#fff" /></Pressable>
            <T w={600} color={night.mut} style={{ flex: 1 }}>{m.ref} · {fmtDay(m.delivered_at ?? m.planned_at)}</T><View><Chip tone={statusTone[m.status]}>{t(`status.${m.status}`)}</Chip></View>
          </View>
          <T w={700} size={26} color="#fff">{trip(m)}</T>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 13, paddingBottom: inset.bottom + 26 }}>
          {m.status === 'cancelled' && !!m.cancel_reason && <View style={{ backgroundColor: c.redBg, borderRadius: 17, padding: 14 }}><T size={13.5} color={c.red}>{t('cancel.reason')}</T><T w={600} color={c.red}>{m.cancel_reason}</T></View>}
          <StopsCard m={m} onNavigate={setNav} /><LoadCard m={m} client={d.ctx?.clients[m.id]} />
          {d.me && <MissionDocs missionId={m.id} companyId={d.me.company_id} driverId={d.me.id} />}
        </ScrollView>
      </View>}
      <NavSheet place={nav} onClose={() => setNav(null)} />
    </Modal>
  )
}

const longDay = (s: string) => new Date(s).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' })
export function AlertsTab({ d, n }: { d: Driver; n: ReturnType<typeof useNotifs> }) {
  const { t } = useTranslation(), { c } = useTheme()
  // \u2068…\u2069 : une référence ou une ville garde son sens d'écriture dans une phrase en arabe
  const text = (x: Notif) => t(`nt.${x.kind}`, Object.fromEntries(Object.entries(x.params).map(([k, v]) => [k, `\u2068${k === 'date' ? longDay(String(v)) : k === 'paper' ? t(`f.${v}`) : v}\u2069`]))).replace(/ ([:;?!])/g, '\u00a0$1')
  return (
    <Page title={t('nt.title')} d={{ ...d, refresh: async () => { await Promise.all([d.refresh(), n.load()]) } }} right={n.unread ? <Pressable onPress={n.markRead} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}><T w={600} color="#bcd4ff">{t('drv.markRead', { n: n.unread })}</T></Pressable> : undefined}>
      {(n.failed || !n.rows.length) && <Empty icon="bell" title={t(n.failed ? 'nt.unavailable' : 'nt.none')} />}
      {n.rows.map((x) => { const icon: IconName = /license|paper/.test(x.kind) ? 'license' : x.tone === 'bad' ? 'alert' : 'missions', [bg, ink] = x.tone === 'bad' ? [c.redBg, c.red] : x.tone === 'warn' ? [c.warnBg, c.warn] : x.tone === 'good' ? [c.okBg, c.ok] : [c.tint, c.emText]; return (
        <Card key={x.id} style={{ flexDirection: 'row', gap: 13, padding: 15 }}>
          <View style={{ width: 42, height: 42, borderRadius: 15, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={20} color={ink} /></View>
          <View style={{ flex: 1, gap: 3 }}><T w={x.read_at ? 400 : 600}>{text(x)}</T>{!!x.params.reason && <T mut size={14}>{x.params.reason}</T>}<T mut size={13}>{new Date(x.created_at).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</T></View>
          {!x.read_at && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.em, marginTop: 6 }} />}
        </Card>) })}
    </Page>
  )
}

/** Papiers du chauffeur et leur validité (tenus à jour par le bureau). */
function Papers({ me }: { me: Me | null }) {
  const { t } = useTranslation(), { c } = useTheme()
  const rows = ([['f.license', me?.license_category, me?.license_until], ['f.cin', me?.cin, me?.cin_until], ['f.medical', null, me?.medical_until], ['f.proCard', me?.pro_card_number, me?.pro_card_until]] as const).filter(([, no, until]) => no || until)
  if (!rows.length) return null
  const today = new Date().toISOString().slice(0, 10), soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)
  return <>
    <Title>{t('drv.papers')}</Title>
    <Card style={{ paddingVertical: 5 }}>
      {rows.map(([label, no, until], i) => (
        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderColor: c.line }}>
          <View style={{ flex: 1 }}><T w={600}>{t(label)}</T>{!!no && <T mut size={14}>{`\u2068${no}\u2069`}</T>}</View>
          {!!until && <Chip tone={until < today ? 'bad' : until <= soon ? 'warn' : 'ok'}>{until < today ? t('fleet.expired') : `\u2068${longDay(until)}\u2069`}</Chip>}
        </View>
      ))}
    </Card>
  </>
}

export function ProfileTab({ d }: { d: Driver }) {
  const { t, i18n } = useTranslation(), { c, choice, setChoice } = useTheme(), toast = useToast()
  const [out, setOut] = useState(false)
  const name = d.me?.full_name ?? '', truck = d.vehicles.find((v) => v.id === d.me?.default_vehicle_id)
  const pick = (on: boolean, label: string, onPress: () => void, icon?: IconName) => (
    <Tap key={label} role="radio" selected={on} onPress={onPress} style={{ flex: 1, minHeight: icon ? 76 : 52, borderRadius: 17, borderWidth: 1.5, borderColor: on ? c.em : c.line, backgroundColor: on ? c.tint : c.card, alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 6 }}>
      {icon && <Icon name={icon} size={21} color={on ? c.emText : c.mut} />}<T w={600} size={14.5} color={on ? c.emText : c.ink} center>{label}</T>
    </Tap>
  )
  return (
    <Page title={t('drv.profile')} d={d} right={
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 58, height: 58, borderRadius: 21, backgroundColor: c.em, alignItems: 'center', justifyContent: 'center' }}><T w={700} size={21} color="#fff">{name.split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase()}</T></View>
        <View style={{ flex: 1 }}><T w={700} size={19} color="#fff">{name}</T>{d.ctx?.company && <T color={night.mut}>{d.ctx.company}</T>}</View>
      </View>}>
      {truck && <Card style={{ paddingVertical: 5 }}><Row icon="truck" label={truck.model ?? t('drv.myTruck')} value={truck.plate} last /></Card>}
      {d.ctx?.phone && <Btn title={t('drv.callOffice')} icon="call" kind="plain" onPress={() => { Linking.openURL(`tel:${d.ctx!.phone!.replace(/[^+\d]/g, '')}`).catch(() => toast(t('drv.cantOpen'))) }} />}
      <Papers me={d.me} />
      <Title>{t('common.language')}</Title>
      <View style={{ gap: 9 }} accessibilityRole="radiogroup">{[LANGS.slice(0, 2), LANGS.slice(2)].map((l, i) => <View key={i} style={{ flexDirection: 'row', gap: 9 }}>{l.map((x) => pick(i18n.language === x.code, x.label, () => { setLanguage(x.code) }))}</View>)}</View>
      <Title>{t('drv.look')}</Title>
      <View style={{ flexDirection: 'row', gap: 9 }} accessibilityRole="radiogroup">{THEMES.map((x) => pick(choice === x, t(`drv.theme.${x}`), () => setChoice(x), x === 'light' ? 'sun' : x === 'dark' ? 'moon' : 'phone2'))}</View>
      <View style={{ height: 6 }} />
      <Btn title={t('auth.logout')} icon="logout" kind="plain" onPress={() => setOut(true)} />
      <T mut size={13} center>TUFU {Constants.expoConfig?.version ?? ''}</T>
      <Sheet open={out} onClose={() => setOut(false)} icon="logout" title={t('auth.logoutConfirm')} text={d.trip ? t('drv.logoutTrip') : undefined}>
        <Btn title={t('auth.logout')} kind="danger" onPress={() => { setOut(false); d.signOut() }} /><Btn title={t('common.cancel')} kind="soft" onPress={() => setOut(false)} />
      </Sheet>
    </Page>
  )
}
