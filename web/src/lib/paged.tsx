import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Icon from '../components/Icon'
import { plain } from './places'

const SIZES = [10, 30, 50, 100], KEY = 'tufu-rows'
const saved = () => { try { const n = Number(localStorage.getItem(KEY)); return SIZES.includes(n) ? n : 10 } catch { return 10 } }

/** Filtre par statut : `of` donne le statut d'une ligne, `keys` l'ordre des choix, `label` leur texte. */
export interface StatusFilter<T> { of: (row: T) => string; keys: string[]; label: (key: string) => string }

/**
 * Tableau par pages avec recherche. `text` donne ce qu'on peut chercher dans une ligne (ou null : pas de recherche).
 * `tools` se place au-dessus du tableau, `pager` au-dessous, `none` remplace le message « vide » quand la recherche ne trouve rien.
 */
export function usePaged<T>(rows: T[], text: ((row: T) => unknown[]) | null, start = '', status?: StatusFilter<T>) {
  const { t } = useTranslation()
  const [q, setQ] = useState(start), [size, setSizeState] = useState(saved), [page, setPage] = useState(0), [st, setSt] = useState('')
  useEffect(() => { setQ(start); setSt(''); setPage(0) }, [start])
  const words = plain(q).split(' ').filter(Boolean)
  const kept = st && status ? rows.filter((r) => status.of(r) === st) : rows
  const found = useMemo(() => (!text || !words.length ? kept : kept.filter((r) => { const s = plain(text(r).filter((x) => x != null && x !== '').join(' ')); return words.every((w) => s.includes(w)) })), [rows, q, st, status && rows.map(status.of).join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const pages = Math.max(1, Math.ceil(found.length / size)), p = Math.min(page, pages - 1)
  const setSize = (n: number) => { setPage(Math.floor((p * size) / n)); setSizeState(n); try { localStorage.setItem(KEY, String(n)) } catch { /* ignore */ } }
  const view = found.slice(p * size, (p + 1) * size)
  const go = (n: number, icon: string, label: string, off: boolean) => <button type="button" className="ib" disabled={off} onClick={() => setPage(n)} aria-label={t(label)} title={t(label)}><Icon name={icon} size={18} /></button>
  const count = (k: string) => rows.reduce((n, r) => n + Number(status!.of(r) === k), 0)
  const tools = (text || status) && rows.length > 0 ? (
    <div className="ltools">
      {text && <label className="lsearch"><Icon name="search" size={18} /><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} placeholder={t('lst.search')} aria-label={t('lst.search')} /></label>}
      {status && <select className={st ? 'on' : ''} value={st} onChange={(e) => { setSt(e.target.value); setPage(0) }} aria-label={t('lst.status')}>
        <option value="">{t('co.allStatus')} ({rows.length})</option>
        {status.keys.map((k) => <option key={k} value={k}>{status.label(k)} ({count(k)})</option>)}
      </select>}
    </div>
  ) : null
  const pager = found.length > SIZES[0] ? (
    <nav className="pgr" aria-label={t('lst.pages')}>
      <label>{t('lst.rows')}<select value={size} onChange={(e) => setSize(Number(e.target.value))}>{SIZES.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
      <span className="note"><bdi dir="ltr">{p * size + 1}–{Math.min(found.length, (p + 1) * size)}</bdi> / {found.length}</span>
      <span className="pgb">
        {go(0, 'first', 'lst.first', p === 0)}{go(p - 1, 'prev', 'lst.prev', p === 0)}
        <b>{t('lst.page', { n: p + 1, of: pages })}</b>
        {go(p + 1, 'next', 'lst.next', p >= pages - 1)}{go(pages - 1, 'last', 'lst.last', p >= pages - 1)}
      </span>
    </nav>
  ) : null
  return { view, found, tools, pager, q, none: rows.length ? t('lst.none') : t('common.empty') }
}
