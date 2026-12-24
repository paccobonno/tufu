import { useEffect } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import type { Mission, Position, Vehicle } from '../lib/types'
import { isFresh } from '../lib/useLivePositions'

const icon = (label: string, live: boolean, selected: boolean) =>
  L.divIcon({
    className: '',
    html: `<div class="vm${live ? ' live' : ''}${selected ? ' on' : ''}"><span>${label.replace(/[<>&"]/g, '')}</span></div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  })

const MOROCCO = L.latLngBounds([27.6, -13.2], [35.9, -1.0])

function FitTo({ points }: { points: [number, number][] }) {
  const map = useMap()
  const fit = () => {
    map.invalidateSize()
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 11 })
    else map.fitBounds(MOROCCO, { padding: [10, 10] })
  }
  useEffect(fit, [map, points.length]) // eslint-disable-line react-hooks/exhaustive-deps
  // La carte peut être créée avant que son cadre ait sa taille finale (mobile, menu, onglets) : on recalcule
  useEffect(() => {
    const el = map.getContainer()
    let w = el.clientWidth, hgt = el.clientHeight
    const ro = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - w) > 2 || Math.abs(el.clientHeight - hgt) > 2) { w = el.clientWidth; hgt = el.clientHeight; fit() }
    })
    ro.observe(el)
    const t = setTimeout(fit, 300)
    return () => { ro.disconnect(); clearTimeout(t) }
  }, [map]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

interface Props {
  vehicles: Vehicle[]
  positions: Record<string, Position>
  missions?: Mission[]
  selected?: string | null
  onSelect?: (vehicleId: string) => void
  height?: number
}

export default function LiveMap({ vehicles, positions, missions = [], selected, onSelect, height = 560 }: Props) {
  const withPos = vehicles.filter((v) => positions[v.id])
  const pts = withPos.map((v) => [positions[v.id].lat, positions[v.id].lng] as [number, number])
  const selMission = missions.find((m) => m.vehicle_id === selected && (m.status === 'en_route' || m.status === 'paused'))
  const route =
    selMission && selMission.origin_lat != null && selMission.dest_lat != null && selected && positions[selected]
      ? ([
          [selMission.origin_lat, selMission.origin_lng!],
          [positions[selected].lat, positions[selected].lng],
          [selMission.dest_lat, selMission.dest_lng!],
        ] as [number, number][])
      : null

  return (
    <div className="map" style={{ height: `min(${height}px, 62vh)` }}>
      <MapContainer center={[31.8, -7.1]} zoom={5} minZoom={3} style={{ height: '100%' }} scrollWheelZoom={false} touchZoom dragging>
        <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitTo points={pts} />
        {route && <Polyline positions={route} pathOptions={{ color: '#ff8fab', weight: 6, dashArray: '2 10' }} />}
        {withPos.map((v, i) => {
          const p = positions[v.id]
          return (
            <Marker
              key={v.id}
              position={[p.lat, p.lng]}
              icon={icon(String(i + 1), isFresh(p), selected === v.id)}
              eventHandlers={{ click: () => onSelect?.(v.id) }}
            >
              <Tooltip direction="top" offset={[0, -18]}>{v.plate}{p.speed_kmh != null ? ` · ${Math.round(p.speed_kmh)} km/h` : ''}</Tooltip>
            </Marker>
          )
        })}
      </MapContainer>
    </div>
  )
}
