// Trajet simulé Casablanca → Agadir : le navigateur ne demande jamais la vraie position.
import storage from './storage'
export const Accuracy = { High: 4 }
export const ActivityType = { AutomotiveNavigation: 2 }
let granted = false, tracking = false, k = 0
const perm = async () => ({ status: granted ? 'granted' : 'undetermined', granted, canAskAgain: true })
const ask = async () => { granted = true; return perm() }
export const getForegroundPermissionsAsync = perm, getBackgroundPermissionsAsync = perm
export const requestForegroundPermissionsAsync = ask, requestBackgroundPermissionsAsync = ask
export const hasStartedLocationUpdatesAsync = async () => tracking
export const startLocationUpdatesAsync = async () => { tracking = true }
export const stopLocationUpdatesAsync = async () => { tracking = false }
export async function getCurrentPositionAsync() {
  const trip = JSON.parse((await storage.getItem('tufu-trip')) ?? '{}') as { paused?: boolean }
  if (!trip.paused) k = Math.min(1, k + 0.002)
  const kmh = trip.paused ? 0 : 76 + Math.sin(Date.now() / 5000) * 7
  return { timestamp: Date.now(), coords: { latitude: 33.57 - 3.15 * k, longitude: -7.59 - 2.01 * k, speed: kmh / 3.6, heading: 210, accuracy: 8 } }
}
export async function watchPositionAsync(_o: unknown, cb: (l: Awaited<ReturnType<typeof getCurrentPositionAsync>>) => void) {
  const tick = () => { getCurrentPositionAsync().then(cb) }
  tick()
  const timer = setInterval(tick, 2000)
  return { remove: () => clearInterval(timer) }
}
