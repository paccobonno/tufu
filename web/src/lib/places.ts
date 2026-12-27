/** Aide à la saisie des lieux : villes, ports et aéroports connus, puis adresses OpenStreetMap (service Photon). */
export type PlaceKind = 'city' | 'port' | 'airport' | 'address'
export interface Place { name: string; lat: number; lng: number; kind: PlaceKind; country?: string; detail?: string }
interface Entry extends Place { key: string; words: string }

export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[أإآ]/g, 'ا').replace(/[-'’()/]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()

let all: Promise<Entry[]> | null = null
const load = () => (all ??= import('./placesData').then(({ CITIES, PORTS, AIRPORTS }) => {
  const read = (text: string, kind: PlaceKind, alias = '') => text.split('\n').map((l): Entry => {
    const [name, lat, lng, country = '', other = ''] = l.split('|')
    return { name, lat: +lat, lng: +lng, kind, country: country || 'MA', key: plain(name), words: ` ${plain(`${name} ${other} ${alias}`)}` }
  })
  return [...read(CITIES, 'city'), ...read(PORTS, 'port', 'ميناء puerto'), ...read(AIRPORTS, 'airport', 'مطار airport aeropuerto')]
}).catch((e) => { all = null; throw e }))

/** Lieux connus qui correspondent au texte, les plus proches de la saisie d'abord. */
export async function knownPlaces(q: string, citiesOnly = false, max = 7): Promise<Place[]> {
  const n = plain(q)
  if (!n) return []
  const rank = (e: Entry) => (e.key === n ? 0 : e.key.startsWith(n) ? 1 : e.words.includes(` ${n}`) ? 2 : n.split(' ').every((w) => e.words.includes(` ${w}`)) ? 3 : 9)
  const hits = (await load()).filter((e) => !citiesOnly || e.kind === 'city').map((e, i) => ({ e, r: rank(e), i })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r || a.i - b.i)
  // Les ports et aéroports d'une ville ne sont pas cachés derrière une longue liste de villes
  const top = hits.slice(0, max), hub = hits.filter((x) => x.e.kind !== 'city').slice(0, 2).filter((x) => !top.includes(x))
  return [...top.slice(0, max - hub.length), ...hub].map((x) => x.e)
}

/** Coordonnées d'un lieu connu écrit en entier. */
export async function exactPlace(q: string): Promise<Place | null> {
  const n = plain(q)
  return (await load()).find((e) => e.key === n) ?? null
}

/** Adresses, zones et entreprises : recherche en ligne, sans clé ni compte. Le Maroc d'abord. */
export async function searchAddress(q: string, lng: string, citiesOnly: boolean, signal: AbortSignal): Promise<Place[]> {
  const u = new URL('https://photon.komoot.io/api/')
  u.searchParams.set('q', q); u.searchParams.set('limit', '6'); u.searchParams.set('lat', '32.5'); u.searchParams.set('lon', '-6.8'); u.searchParams.set('zoom', '6')
  if (lng === 'fr' || lng === 'en') u.searchParams.set('lang', lng)
  if (citiesOnly) for (const v of ['place:city', 'place:town', 'place:village']) u.searchParams.append('osm_tag', v)
  const r = await fetch(u, { signal })
  if (!r.ok) return []
  const j = (await r.json()) as { features?: { geometry: { coordinates: [number, number] }; properties: Record<string, string> }[] }
  const seen = new Set<string>()
  return (j.features ?? []).flatMap(({ geometry: g, properties: p }) => {
    const street = [p.housenumber, p.street].filter(Boolean).join(' '), title = p.name || street
    const town = p.city || p.county || p.state || ''
    if (!title) return []
    const name = [...new Set([title, p.name && street ? street : '', town])].filter(Boolean).join(', ').slice(0, 120)
    if (seen.has(name)) return []
    seen.add(name)
    return [{ name: citiesOnly ? title : name, lat: g.coordinates[1], lng: g.coordinates[0], kind: ['city', 'town', 'village'].includes(p.osm_value) ? 'city' : 'address', country: p.countrycode, detail: [citiesOnly ? p.state : p.district, p.country].filter(Boolean).join(', ') } as Place]
  })
}
