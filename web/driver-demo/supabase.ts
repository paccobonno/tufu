// Remplace mobile/src/supabase.ts dans la démonstration : même client factice que /demo/, avec la journée d'un chauffeur.
import { demoClient, demoEmit, demoOn, demoTables as T } from '../src/lib/demo'
import { sampleDoc } from './shims/image-picker'

const at = (days: number) => new Date(Date.now() + days * 864e5).toISOString()
const ME = T.drivers[0]
const city: Record<string, [number, number]> = { Casablanca: [33.57, -7.59], Agadir: [30.42, -9.6], Marrakech: [31.63, -8], Tanger: [35.76, -5.83], Rabat: [34.02, -6.84], Fès: [34.03, -5] }
const mission = (n: number, origin: string, destination: string, days: number, client: number, cargo: string, quantity: string, x: object = {}) => ({
  ...T.missions[0], id: `drv-${n}`, ref: `M-2026-${String(130 + n).padStart(4, '0')}`, origin, destination, client_id: T.clients[client].id, cargo, quantity, quantity_value: null,
  origin_lat: city[origin][0], origin_lng: city[origin][1], dest_lat: city[destination][0], dest_lng: city[destination][1],
  driver_id: ME.id, vehicle_id: ME.default_vehicle_id, planned_at: at(days), status: 'planned', started_at: null, delivered_at: null, exit_controls: [], seal_number: null, cancel_reason: null, ...x,
})
const note = (kind: string, tone: string, params: object, days: number, read = false) => ({ id: crypto.randomUUID(), scope: 'app', kind, tone, params, link: null, read_at: read ? at(days) : null, created_at: at(days) })
const about = (m: ReturnType<typeof mission>) => ({ ref: m.ref, from: m.origin, to: m.destination, date: m.planned_at })

Object.assign(T.profiles[0], { full_name: ME.full_name, role: 'driver', active: true })
ME.user_id = T.profiles[0].id
const today = mission(5, 'Casablanca', 'Agadir', 0, 0, 'Sucre en sacs', '18 t', { exit_controls: ['sealed', 'weighing'], seal_number: '004512' })
const next = mission(6, 'Agadir', 'Marrakech', 1, 1, 'Huile alimentaire', '22 t')
const past = [
  mission(4, 'Tanger', 'Casablanca', -2, 2, 'Produits laitiers', '14 t', { status: 'delivered', delivered_at: at(-1.8) }),
  mission(3, 'Rabat', 'Fès', -4, 3, 'Engrais', '26 t', { status: 'delivered', delivered_at: at(-3.9) }),
  mission(2, 'Marrakech', 'Rabat', -6, 4, 'Palettes mixtes', '24 t', { status: 'cancelled', cancel_reason: 'Chargement reporté par le client' }),
]
T.missions = [today, next, ...past]
T.notifications = [note('mission_assigned', 'info', about(today), -0.1), note('my_license_soon', 'warn', { date: at(24) }, -1, true), note('mission_cancelled', 'bad', { ref: past[2].ref, reason: past[2].cancel_reason }, -6, true)]
T.mission_documents = past.slice(0, 2).map((m, i) => {
  const path = `demo/${m.id}.jpg`
  demoClient.storage.from().put(path, sampleDoc(m.ref))
  return { id: `doc-${i}`, mission_id: m.id, driver_id: ME.id, kind: 'delivery_note', path, created_at: m.delivered_at }
})

// Pendant la première mission, le bureau en attribue une nouvelle : la cloche et la liste se mettent à jour
let sent = false
demoOn('missions', (r) => {
  if (sent || r.status !== 'en_route') return
  sent = true
  setTimeout(() => {
    const m = mission(7, 'Marrakech', 'Tanger', 3, 5, 'Bobines d’acier', '22 t')
    T.missions.push(m)
    const n = note('mission_assigned', 'info', about(m), 0)
    T.notifications.unshift(n); demoEmit('notifications', n)
  }, 20_000)
})

export const supabase = demoClient
