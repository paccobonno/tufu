import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import { duration, type LiveRow, type LiveState } from '../lib/live'
import Icon from './Icon'

const TRUCK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>'
const icon = (n: number, state: LiveState, selected: boolean) =>
  L.divIcon({ className: '', html: `<div class="vm ${state}${selected ? ' on' : ''}">${TRUCK}<b>${n}</b></div>`, iconSize: [42, 50], iconAnchor: [21, 50] })

const MOROCCO = L.latLngBounds([27.6, -13.2], [35.9, -1.0])

function FitTo({ points }: { points: [number, number][] }) {
  const map = useMap()
  // Sans animation : quitter la page pendant un mouvement de la carte provoquait une erreur
  const fit = () => {
    map.invalidateSize()
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [70, 70], maxZoom: 11, animate: false })
    else map.fitBounds(MOROCCO, { padding: [10, 10], animate: false })
  }
  useEffect(fit, [map, points.length]) // eslint-disable-line react-hooks/exhaustive-deps
  // La carte peut être créée avant que son cadre ait sa taille finale (mobile, menu, plein écran) : on recalcule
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

interface Props { rows: LiveRow[]; selected?: string | null; onSelect?: (vehicleId: string) => void; height?: number }

export default function LiveMap({ rows, selected, onSelect, height = 560 }: Props) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const [layer, setLayer] = useState<'map' | 'sat'>('map')
  const shown = rows.map((r, i) => ({ ...r, n: i + 1 })).filter((r) => r.p)
  const sel = shown.find((r) => r.v.id === selected)
  const line = (sel ? [sel] : shown).filter((r) => r.m && r.m.origin_lat != null && r.m.dest_lat != null)
  const full = () => { if (document.fullscreenElement) document.exitFullscreen(); else box.current?.requestFullscreen?.().catch(() => {}) }

  return (
    <div className="map" ref={box} style={{ height: `min(${height}px, 70vh)` }}>
      <MapContainer center={[31.8, -7.1]} zoom={5} minZoom={3} style={{ height: '100%' }} scrollWheelZoom={false} touchZoom dragging>
        {layer === 'map'
          ? <TileLayer key="map" className="osm" attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          : <TileLayer key="sat" maxNativeZoom={14} attribution='Sentinel-2 cloudless 2016 &copy; <a href="https://s2maps.eu">EOX</a> (Copernicus Sentinel data 2016)' url="https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg" />}
        <FitTo points={shown.map((r) => [r.p!.lat, r.p!.lng])} />
        {line.map((r) => (
          <Polyline key={r.v.id} positions={[[r.m!.origin_lat!, r.m!.origin_lng!], [r.p!.lat, r.p!.lng]]} pathOptions={{ color: '#0a6cff', weight: 4 }} />
        ))}
        {line.map((r) => (
          <Polyline key={`${r.v.id}d`} positions={[[r.p!.lat, r.p!.lng], [r.m!.dest_lat!, r.m!.dest_lng!]]} pathOptions={{ color: '#0a6cff', weight: 4, opacity: 0.6, dashArray: '2 9' }} />
        ))}
        {shown.map((r) => {
          const on = selected === r.v.id
          return (
            <Marker key={r.v.id} position={[r.p!.lat, r.p!.lng]} icon={icon(r.n, r.state, on)} zIndexOffset={on ? 1000 : 0} eventHandlers={{ click: () => onSelect?.(r.v.id) }}>
              {on ? (
                <Tooltip key="on" permanent direction="right" offset={[24, -28]} className="maptip">
                  <b dir="ltr">{r.v.plate}</b>
                  <span className={`st ${r.state}`}><i />{t(`dash.state.${r.state}`)}</span>
                  <span>{t('live.speed')} : <bdi dir="ltr">{Math.round(r.p!.speed_kmh ?? 0)} km/h</bdi></span>
                  {r.eta != null && <span>{t('dash.eta')} : <bdi dir="ltr">≈ {duration(r.eta)}</bdi></span>}
                </Tooltip>
              ) : <Tooltip key="off" direction="top" offset={[0, -48]}><bdi dir="ltr">{r.v.plate}</bdi></Tooltip>}
            </Marker>
          )
        })}
      </MapContainer>
      <div className="mtabs" role="group" aria-label={t('dash.layers')}>
        <button aria-pressed={layer === 'map'} onClick={() => setLayer('map')}><Icon name="map" size={17} />{t('dash.map')}</button>
        <button aria-pressed={layer === 'sat'} onClick={() => setLayer('sat')}><Icon name="satellite" size={17} />{t('dash.satellite')}</button>
      </div>
      <button className="mfull" onClick={full}><Icon name="expand" size={17} /><span>{t('dash.fullscreen')}</span></button>
      <div className="mleg">{(['live', 'paused', 'lost'] as const).map((s) => <span key={s} className={`st ${s}`}><i />{t(`dash.state.${s}`)}</span>)}</div>
    </div>
  )
}
