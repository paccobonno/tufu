import { useEffect, useState } from 'react'
import { BackHandler, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { useDriver, useNotifs } from '../driver'
import { night, useTheme } from '../theme'
import { Btn, T, Tap } from '../ui'
import Icon, { type IconName } from '../components/Icon'
import Logo from '../components/Logo'
import MissionTab from './MissionTab'
import { AlertsTab, ProfileTab, TripsTab } from './OtherTabs'

const TABS = [['mission', 'missions', 'driver.tab.now'], ['trips', 'list', 'drv.trips'], ['alerts', 'bell', 'nt.title'], ['profile', 'user', 'drv.profile']] as const satisfies readonly (readonly [string, IconName, string])[]
type Tab = typeof TABS[number][0]

export default function Home() {
  const { t } = useTranslation(), { c } = useTheme(), inset = useSafeAreaInsets()
  const d = useDriver(), n = useNotifs(() => { d.load().catch(() => {}) })
  const [tab, setTab] = useState<Tab>('mission')
  // Quitter l'onglet des notifications les marque comme lues
  const open = (k: Tab) => { if (tab === 'alerts' && k !== 'alerts') n.markRead(); setTab(k) }
  // Retour du téléphone : d'abord revenir à la mission, ensuite seulement quitter l'app
  useEffect(() => { if (tab === 'mission') return; const s = BackHandler.addEventListener('hardwareBackPress', () => { open('mission'); return true }); return () => s.remove() }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps

  if (d.state === 'loading') return <Skeleton />
  if (d.state === 'notDriver') return (
    <View style={{ flex: 1, backgroundColor: night.bg, padding: 24, paddingTop: inset.top + 30, paddingBottom: inset.bottom + 24, justifyContent: 'space-between' }}>
      <Logo size={46} />
      <View style={{ gap: 10 }}><T w={700} size={26} color="#fff">{t('drv.notDriverTitle')}</T><T size={16} color={night.mut}>{t('role.notDriver')}</T></View>
      <Btn title={t('auth.logout')} onPress={d.signOut} />
    </View>
  )
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1 }}>{tab === 'mission' ? <MissionTab d={d} /> : tab === 'trips' ? <TripsTab d={d} /> : tab === 'alerts' ? <AlertsTab d={d} n={n} /> : <ProfileTab d={d} />}</View>
      <View style={{ flexDirection: 'row', backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line, paddingTop: 6, paddingBottom: Math.max(8, inset.bottom), paddingHorizontal: 6 }} accessibilityRole="tablist">
        {TABS.map(([k, icon, label]) => { const on = tab === k; return (
          <Tap key={k} role="tab" selected={on} onPress={() => open(k)} label={k === 'alerts' && n.unread ? `${t(label)} (${n.unread})` : t(label)} style={{ flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            <View style={{ width: 54, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.tint : 'transparent' }}>
              <Icon name={icon} size={22} color={on ? c.emText : c.mut} width={on ? 2.3 : 2} />
              {k === 'alerts' && n.unread > 0 && <View style={{ position: 'absolute', top: -3, right: 5, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#e5304b', alignItems: 'center', justifyContent: 'center' }}><T w={700} size={11} color="#fff" style={{ lineHeight: 14 }}>{n.unread > 9 ? '9+' : n.unread}</T></View>}
            </View>
            <T w={on ? 600 : 500} size={12} color={on ? c.emText : c.mut} numberOfLines={1} maxFontSizeMultiplier={1.1}>{t(label)}</T>
          </Tap>) })}
      </View>
    </View>
  )
}

/** Forme de l'écran pendant le premier chargement. */
function Skeleton() {
  const { c } = useTheme(), inset = useSafeAreaInsets()
  const bar = (w: number | `${number}%`, h: number, color: string, r = 12) => <View style={{ width: w, height: h, borderRadius: r, backgroundColor: color }} />
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ backgroundColor: night.bg, padding: 20, paddingTop: inset.top + 16, paddingBottom: 52, gap: 20 }}><Logo size={38} name={false} />{bar('78%', 34, night.raised)}{bar('100%', 90, night.raised, 24)}{bar('60%', 24, night.raised)}</View>
      <View style={{ marginTop: -26, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: c.bg, padding: 16, gap: 14 }}>{bar('100%', 92, c.card, 22)}{bar('100%', 150, c.card, 22)}{bar('100%', 120, c.card, 22)}</View>
    </View>
  )
}
