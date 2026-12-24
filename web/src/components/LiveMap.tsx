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

function FitTo({ points }: { points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 11 })
  }, [map, points.length]) // eslint-disable-line react-hooks/exhaustive-deps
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
      <MapContainer center={[32.5, -6.5]} zoom={6} style={{ height: '100%' }} scrollWheelZoom>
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
