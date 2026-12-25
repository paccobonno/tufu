import * as Location from 'expo-location'
import * as TaskManager from 'expo-task-manager'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from './supabase'
import i18n from './i18n'

export const TASK = 'tufu-live-position'
const TRIP_KEY = 'tufu-trip'

export interface Trip { missionId: string; vehicleId: string; driverId: string; companyId: string; paused?: boolean; mode?: 'full' | 'fg' }

export const getTrip = async (): Promise<Trip | null> => {
  const s = await AsyncStorage.getItem(TRIP_KEY)
  return s ? (JSON.parse(s) as Trip) : null
}
export const saveTrip = (t: Trip | null) => (t ? AsyncStorage.setItem(TRIP_KEY, JSON.stringify(t)) : AsyncStorage.removeItem(TRIP_KEY))

let lastHistory = 0

/** Envoie une position : met à jour la ligne « dernière position » et ajoute un point d'historique (1 par 30 s max). */
export async function sendPosition(loc: Location.LocationObject, trip: Trip) {
  const speed = loc.coords.speed != null && loc.coords.speed >= 0 ? loc.coords.speed * 3.6 : null
  const row = {
    vehicle_id: trip.vehicleId,
    company_id: trip.companyId,
    driver_id: trip.driverId,
    mission_id: trip.missionId,
    lat: loc.coords.latitude,
    lng: loc.coords.longitude,
    speed_kmh: trip.paused ? 0 : speed,
    heading: loc.coords.heading,
    accuracy_m: loc.coords.accuracy,
    recorded_at: new Date(loc.timestamp).toISOString(),
  }
  await supabase.from('vehicle_positions').upsert(row, { onConflict: 'vehicle_id' })
  if (loc.timestamp - lastHistory > 30_000) {
    lastHistory = loc.timestamp
    await supabase.from('position_history').insert({
      company_id: trip.companyId, vehicle_id: trip.vehicleId, mission_id: trip.missionId,
      lat: row.lat, lng: row.lng, speed_kmh: row.speed_kmh, recorded_at: row.recorded_at,
    })
  }
}

// Tâche exécutée par le système, y compris écran éteint / app en arrière-plan
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return
  const trip = await getTrip()
  if (!trip) return
  const latest = data.locations[data.locations.length - 1]
  try { await sendPosition(latest, trip) } catch { /* réseau absent : le prochain point repartira */ }
})

/** Demande les permissions (premier plan puis arrière-plan). */
export async function askPermissions(): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync()
  if (fg.status !== 'granted') return false
  const bg = await Location.requestBackgroundPermissionsAsync()
  return bg.status === 'granted'
}

export async function startTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) return
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 5000,          // Android : toutes les 5 s
    distanceInterval: 20,        // ou tous les 20 m
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.AutomotiveNavigation,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: i18n.t('driver.notifTitle'),
      notificationBody: i18n.t('driver.notifBody'),
      notificationColor: '#0a66ff',
    },
  })
}

export async function stopTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK)
}
