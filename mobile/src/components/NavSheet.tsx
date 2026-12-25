import { useTranslation } from 'react-i18next'
import { openNavigation, type NavApp } from '../nav'
import { Btn, Sheet, useToast } from '../ui'

export interface Place { lat?: number | null; lng?: number | null; label: string; title: string }

/** Choix de l'app de navigation (Google Maps ou Waze) pour une adresse. */
export default function NavSheet({ place, onClose }: { place: Place | null; onClose: () => void }) {
  const { t } = useTranslation(), toast = useToast()
  const go = async (app: NavApp) => { onClose(); if (place) await openNavigation(app, place).catch(() => toast(t('drv.cantOpen'))) }
  return (
    <Sheet open={!!place} onClose={onClose} icon="navigate" title={place?.label} text={place?.title}>
      <Btn title={t('route.google')} onPress={() => go('google')} />
      <Btn title={t('route.waze')} kind="soft" onPress={() => go('waze')} />
    </Sheet>
  )
}
