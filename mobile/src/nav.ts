import { Linking } from 'react-native'

export type NavApp = 'google' | 'waze'

/** Ouvre l'itinéraire dans Google Maps ou Waze (l'app si elle est installée, sinon le site). */
export async function openNavigation(app: NavApp, place: { lat?: number | null; lng?: number | null; label: string }) {
  const hasXY = place.lat != null && place.lng != null
  const q = encodeURIComponent(place.label)
  const url = app === 'google'
    ? `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${hasXY ? `${place.lat},${place.lng}` : q}`
    : hasXY ? `https://waze.com/ul?ll=${place.lat},${place.lng}&navigate=yes` : `https://waze.com/ul?q=${q}&navigate=yes`
  await Linking.openURL(url)
}
