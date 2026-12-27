import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { onlineAddress } from '@demo'
import { knownPlaces, lookupAddress, plain, searchAddress, type Place } from '../lib/places'
import Icon from './Icon'

const ICON = { city: 'company', port: 'anchor', airport: 'plane', address: 'pin' } as const

/** Champ lieu avec suggestions : villes, ports et aéroports tout de suite, adresses ensuite. Le texte libre reste accepté. */
export default function PlaceInput({ value, onChange, citiesOnly = false, required, onBlur, invalid }: {
  value: string; onChange: (text: string, place: Place | null) => void; citiesOnly?: boolean; required?: boolean; onBlur?: () => void; invalid?: boolean
}) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false), [near, setNear] = useState<Place[]>([]), [far, setFar] = useState<Place[]>([])
  const [at, setAt] = useState(-1), [busy, setBusy] = useState(false)
  const [more, setMore] = useState<'' | 'offer' | 'none' | 'fail'>('')   // recherche à la demande : proposée, sans résultat, en panne
  const typed = useRef(false), list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (!typed.current) return
    const q = value.trim()
    setAt(-1); setFar([]); setMore('')
    if (!q) { setNear([]); setOpen(false); return }
    let on = true
    const stop = new AbortController()
    knownPlaces(q, citiesOnly).then((r) => { if (on) { setNear(r); setOpen(true) } }, () => {})
    // La recherche en ligne attend la fin de la frappe
    const online = onlineAddress && q.length >= 4
    setBusy(online)
    const timer = online ? setTimeout(() => {
      searchAddress(q, i18n.language, citiesOnly, stop.signal).then((r) => { if (on) { setFar(r); if (!r.length) setMore('offer') } }, () => { if (on) setMore('offer') }).finally(() => { if (on) setBusy(false) })
    }, 350) : undefined
    return () => { on = false; stop.abort(); clearTimeout(timer) }
  }, [value, citiesOnly, i18n.language])

  const names = new Set(near.map((p) => plain(p.name)))
  const rows = [...near, ...far.filter((p) => !names.has(plain(p.name)))].slice(0, 9)
  const pick = (p: Place) => { typed.current = false; setOpen(false); setAt(-1); onChange(p.name, p) }
  const ask = () => {
    const q = value.trim()
    setBusy(true); setMore('')
    lookupAddress(q, i18n.language).then((r) => { setFar(r); setMore(r.length ? '' : 'none') }, () => setMore('fail')).finally(() => setBusy(false))
  }
  const shown = open && (!!rows.length || busy || !!more)
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && open && at < 0 && more === 'offer' && !rows.length) { e.preventDefault(); ask(); return }
    if (e.key === 'Escape' && shown) { e.stopPropagation(); setOpen(false); return }
    if (!open || !rows.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
      setAt(n); list.current?.children[n]?.scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); pick(rows[at]) }
  }
  const region = (p: Place) => {
    if (p.detail) return p.detail
    if (!p.country || p.country === 'MA') return ''
    try { return new Intl.DisplayNames([i18n.language], { type: 'region' }).of(p.country) ?? '' } catch { return p.country }
  }
  return (
    <div className="plc">
      <input role="combobox" aria-expanded={shown} aria-controls={id} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined} aria-invalid={invalid || undefined}
        autoComplete="off" maxLength={160} required={required} value={value} placeholder={t(citiesOnly ? 'plc.cityHint' : 'plc.hint')}
        onChange={(e) => { typed.current = true; onChange(e.target.value, null) }} onKeyDown={key}
        onFocus={() => { if (typed.current && (rows.length || more)) setOpen(true) }} onBlur={() => { setOpen(false); onBlur?.() }} />
      {shown && (
        <ul id={id} role="listbox" ref={list} aria-label={t('plc.list')}>
          {rows.map((p, i) => (
            <li key={`${p.kind}${p.name}${p.lat}`} id={`${id}-${i}`} role="option" aria-selected={i === at}
              onPointerDown={(e) => e.preventDefault()} onClick={(e) => { e.preventDefault(); pick(p) }}>
              <Icon name={ICON[p.kind]} size={18} /><span><b><bdi>{p.name}</bdi></b>{region(p) && <small>{region(p)}</small>}</span><em>{t(`plc.${p.kind}`)}</em>
            </li>
          ))}
          {more === 'offer' && <li className="ask" role="option" aria-selected={false} onPointerDown={(e) => e.preventDefault()} onClick={(e) => { e.preventDefault(); ask() }}><Icon name="search" size={18} /><span><b>{t('plc.ask')}</b></span></li>}
          {(more === 'none' || more === 'fail') && <li className="src" role="status">{t(more === 'none' ? 'plc.none' : 'plc.fail')}</li>}
          {(busy || !!far.length) && <li className="src" aria-hidden="true">{busy ? t('plc.searching') : '© OpenStreetMap'}</li>}
        </ul>
      )}
    </div>
  )
}
