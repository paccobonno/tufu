// react-native dans le navigateur : react-native-web, plus ce qu'il ne fait pas (fenêtres dans le téléphone, alertes).
import { useEffect, type ComponentProps, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import i18n from 'i18next'
import { Animated as WebAnimated, Linking as WebLinking, Platform as WebPlatform, Text as WebText } from 'react-native-web'

export * from 'react-native-web'

/** L'app tourne sous Android ; la barre d'état est dessinée par le téléphone de la page. */
export const Platform = { ...WebPlatform, OS: 'android' }
/** Pas de moteur d'animation natif dans un navigateur. */
export const Animated = { ...WebAnimated, timing: (v: never, o: object) => WebAnimated.timing(v, { ...o, useNativeDriver: false } as never) }
export const BackHandler = { addEventListener: () => ({ remove() {} }) }
export const StatusBar = { currentHeight: 0 }
export const I18nManager = { get isRTL() { return i18n.language === 'ar' }, allowRTL() {}, forceRTL() {} }
export const Linking = { openURL: (u: string) => { window.open(u, '_blank', 'noopener'); return Promise.resolve() }, openSettings: () => Promise.resolve(), addEventListener: WebLinking.addEventListener }

/** En arabe, un texte en lettres latines s'aligne aussi à droite, comme sur le téléphone. */
export const Text = (p: ComponentProps<typeof WebText>) => <WebText dir={i18n.language === 'ar' ? 'rtl' : undefined} {...p} />

const screen = () => document.getElementById('screen')!

export function Modal({ visible, transparent, animationType, onRequestClose, children }: { visible?: boolean; transparent?: boolean; animationType?: string; onRequestClose?: () => void; children?: ReactNode }) {
  useEffect(() => {
    if (!visible) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onRequestClose?.() }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [visible, onRequestClose])
  if (!visible) return null
  return createPortal(<div role="dialog" aria-modal="true" className={`dd-modal ${transparent ? 'fade' : animationType ?? ''}`}>{children}</div>, screen())
}

interface Button { text?: string; onPress?: () => void }
export const Alert = {
  alert(title: string, message?: string, buttons: Button[] = [{ text: 'OK' }]) {
    const box = document.createElement('div')
    screen().append(box)
    const root = createRoot(box)
    const close = (b?: Button) => { root.unmount(); box.remove(); b?.onPress?.() }
    root.render(
      <div className="dd-alert" role="alertdialog" aria-label={title}>
        <div><b>{title}</b>{message && <p>{message}</p>}<div>{buttons.map((b, i) => <button key={i} autoFocus={i === buttons.length - 1} onClick={() => close(b)}>{b.text ?? 'OK'}</button>)}</div></div>
      </div>,
    )
  },
}
