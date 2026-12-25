import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ActivityIndicator, Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import type { StyleProp, TextProps, TextStyle, ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { face, type Weight } from './fonts'
import { useTheme } from './theme'
import Icon, { type IconName } from './components/Icon'

/** Texte de l'app : police du site, taille, graisse et couleur. */
export function T({ size = 15, w = 400, color, mut, center, style, ...p }: TextProps & { size?: number; w?: Weight; color?: string; mut?: boolean; center?: boolean }) {
  const { c } = useTheme(), { i18n } = useTranslation()
  const ar = i18n.language === 'ar'
  return <Text maxFontSizeMultiplier={1.35} {...p} style={[{ fontSize: size, lineHeight: Math.round(size * (ar ? 1.55 : 1.36)), color: color ?? (mut ? c.mut : c.ink) }, face(w, ar), size >= 20 && !ar && { letterSpacing: -0.4 }, center && { textAlign: 'center' }, style]} />
}

/** Surface qui réagit au doigt. */
export function Tap({ children, style, onPress, disabled, label, selected, role = 'button' }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; disabled?: boolean; label?: string; selected?: boolean; role?: 'button' | 'tab' | 'radio' | 'switch' }) {
  const k = useRef(new Animated.Value(1)).current
  const to = (v: number) => Animated.timing(k, { toValue: v, duration: 90, useNativeDriver: true, easing: Easing.out(Easing.quad) }).start()
  const { flex: _f, width: _w, alignSelf: _a, marginTop: _m, ...inner } = StyleSheet.flatten(style) ?? {}
  // Les dimensions (flex, largeur, position) vont au bouton ; l'enveloppe animée le remplit
  return (
    <Pressable onPress={onPress} disabled={disabled} onPressIn={() => to(0.97)} onPressOut={() => to(1)} accessibilityRole={role} accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, selected }} style={outer(style)}>
      <Animated.View style={[inner, { flexGrow: 1, transform: [{ scale: k }], opacity: disabled ? 0.45 : 1 }]}>{children}</Animated.View>
    </Pressable>
  )
}
const outer = (s: StyleProp<ViewStyle>): ViewStyle => { const f = StyleSheet.flatten(s) ?? {}; return { flex: f.flex, width: f.width, alignSelf: f.alignSelf, marginTop: f.marginTop } }

export function Btn({ title, icon, onPress, kind = 'main', busy, disabled, style }: { title: string; icon?: IconName; onPress: () => void; kind?: 'main' | 'soft' | 'plain' | 'danger' | 'dark'; busy?: boolean; disabled?: boolean; style?: ViewStyle }) {
  const { c } = useTheme()
  const bg = kind === 'main' ? c.em : kind === 'danger' ? c.red : kind === 'dark' ? '#0b1a3c' : kind === 'plain' ? c.card : c.soft, ink = kind === 'soft' || kind === 'plain' ? c.ink : '#fff'
  return (
    <Tap onPress={onPress} disabled={disabled || busy} style={{ minHeight: 56, borderRadius: 18, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18, ...style }}>
      {busy ? <ActivityIndicator color={ink} /> : icon && <Icon name={icon} size={21} color={ink} />}
      <T w={600} size={16.5} color={ink} center style={{ flexShrink: 1 }}>{title}</T>
    </Tap>
  )
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c, dark } = useTheme()
  return <View style={[{ backgroundColor: c.card, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: dark ? c.line : '#ffffff', shadowColor: '#284ba0', shadowOpacity: c.shadow, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: dark ? 0 : 2 }, style]}>{children}</View>
}

type Tone = 'plain' | 'ok' | 'warn' | 'bad' | 'info'
export const statusTone: Record<string, Tone> = { planned: 'info', en_route: 'ok', paused: 'warn', delivered: 'ok', cancelled: 'bad' }
export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { c } = useTheme()
  const [bg, ink] = tone === 'ok' ? [c.okBg, c.ok] : tone === 'warn' ? [c.warnBg, c.warn] : tone === 'bad' ? [c.redBg, c.red] : tone === 'info' ? [c.tint, c.emText] : [c.soft, c.mut]
  return <View style={{ backgroundColor: bg, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 4, alignSelf: 'flex-start' }}><T w={600} size={13} color={ink}>{children}</T></View>
}

/** Ligne icône, libellé, valeur. */
export function Row({ icon, label, value, last }: { icon: IconName; label: string; value: string; last?: boolean }) {
  const { c } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 11, borderBottomWidth: last ? 0 : 1, borderColor: c.line }}>
      <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={19} color={c.emText} /></View>
      <View style={{ flex: 1 }}><T size={13} mut>{label}</T><T w={600} size={15.5}>{`\u2068${value}\u2069`}</T></View>
    </View>
  )
}

export function Title({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: -2, minHeight: 28 }}><T w={700} size={18} style={{ flexShrink: 1 }}>{children}</T>{right}</View>
}

export function Empty({ icon, title, text }: { icon: IconName; title: string; text?: string }) {
  const { c } = useTheme()
  return (
    <View style={{ alignItems: 'center', paddingVertical: 44, paddingHorizontal: 24, gap: 8 }}>
      <View style={{ width: 76, height: 76, borderRadius: 28, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}><Icon name={icon} size={34} color={c.emText} width={1.8} /></View>
      <T w={700} size={19} center>{title}</T>{text && <T mut center>{text}</T>}
    </View>
  )
}

/** Panneau qui monte du bas : choix, explications, confirmations. */
export function Sheet({ open, onClose, title, text, icon, children }: { open: boolean; onClose: () => void; title?: string; text?: string; icon?: IconName; children: ReactNode }) {
  const { c } = useTheme(), { t } = useTranslation(), inset = useSafeAreaInsets()
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(4,10,26,0.62)' }]} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} />
        <View style={{ backgroundColor: c.card, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(20, inset.bottom + 12), gap: 11, maxHeight: '90%' }}>
          <View style={{ width: 42, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: 'center', marginBottom: 8 }} />
          {icon && <View style={{ width: 62, height: 62, borderRadius: 22, backgroundColor: c.tint, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={29} color={c.emText} /></View>}
          {title && <T w={700} size={21} center={!!icon}>{title}</T>}
          {text && <T mut center={!!icon} style={{ marginTop: -4, marginBottom: 4 }}>{text}</T>}
          {children}
        </View>
      </View>
    </Modal>
  )
}

/** Message court en haut de l'écran, à la place des fenêtres du système. */
const ToastCtx = createContext<(text: string, tone?: 'ok' | 'bad') => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }: { children: ReactNode }) {
  const inset = useSafeAreaInsets()
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'bad' } | null>(null)
  const y = useRef(new Animated.Value(-160)).current, timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const show = useCallback((text: string, tone: 'ok' | 'bad' = 'bad') => {
    setMsg({ text, tone })
    Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 9 }).start()
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => Animated.timing(y, { toValue: -160, duration: 200, useNativeDriver: true }).start(() => setMsg(null)), 4200)
  }, [y])
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && <Animated.View pointerEvents="none" accessibilityLiveRegion="assertive" style={{ position: 'absolute', top: inset.top + 10, left: 14, right: 14, transform: [{ translateY: y }], zIndex: 50, elevation: 12, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15, borderRadius: 18, backgroundColor: msg.tone === 'ok' ? '#0b7d4b' : '#b3203a', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }}>
        <Icon name={msg.tone === 'ok' ? 'check' : 'alert'} color="#fff" /><T w={500} color="#fff" style={{ flex: 1 }}>{msg.text}</T>
      </Animated.View>}
    </ToastCtx.Provider>
  )
}

/** Point qui bat : position partagée. */
export function Pulse({ color }: { color: string }) {
  const k = useRef(new Animated.Value(0)).current
  useEffect(() => { const a = Animated.loop(Animated.timing(k, { toValue: 1, duration: 1500, useNativeDriver: true, easing: Easing.out(Easing.quad) })); a.start(); return () => a.stop() }, [k])
  return (
    <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: color, opacity: k.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scale: k.interpolate({ inputRange: [0, 1], outputRange: [1, 2.7] }) }] }} />
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color }} />
    </View>
  )
}
