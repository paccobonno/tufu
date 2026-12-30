import { useEffect, useRef, useState } from 'react'
import type { PointerEvent, ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import { cleanInk, drawnInk, makeStamp, storedImage } from '../lib/images'
import type { Settings } from '../lib/settings'
import Icon from './Icon'

type Kind = 'stamp' | 'signature'

/** Paramètres > Cachet et signature : images posées sur les bons de gasoil émis. */
export default function StampCard({ settings, onSaved }: { settings: Settings; onSaved: () => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState(settings.manager_name ?? ''), [ops, setOps] = useState(settings.operator_can_sign !== false)
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [pad, setPad] = useState(false)
  const patch = async (p: Record<string, unknown>) => {
    const { error } = await supabase.from('company_settings').update(p).eq('company_id', settings.company_id)
    if (error) { setErr(friendlyError(error).message); return false }
    setMsg(t('settings.saved')); setTimeout(() => setMsg(''), 2500); onSaved()
    return true
  }
  const store = async (kind: Kind, make: () => Promise<Blob | null>) => {
    setBusy(true); setErr(''); setMsg('')
    try {
      const img = await make()
      if (!img) { setErr(t('stamp.empty')); return }
      if (img.size > 1024 * 1024) { setErr(t('logo.tooBig')); return }
      const path = `${settings.company_id}/${kind}-${Date.now()}.png`, old = kind === 'stamp' ? settings.stamp_path : settings.signature_path
      const { error } = await supabase.storage.from('company-stamps').upload(path, img, { contentType: 'image/png' })
      if (error) { setErr(friendlyError(error).message); return }
      if (await patch({ [`${kind}_path`]: path }) && old) await supabase.storage.from('company-stamps').remove([old])
    } catch { setErr(t('logo.badType')) } finally { setBusy(false) }
  }
  const upload = (kind: Kind) => (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { setErr(t('logo.badType')); return }
    if (file.size > 12 * 1024 * 1024) { setErr(t('stamp.tooBig')); return }
    store(kind, () => cleanInk(file))
  }
  const remove = async (kind: Kind) => { const old = kind === 'stamp' ? settings.stamp_path : settings.signature_path; if (await patch({ [`${kind}_path`]: null }) && old) await supabase.storage.from('company-stamps').remove([old]) }

  // Lien direct depuis le formulaire d'un bon
  const box = useRef<HTMLElement>(null), hash = useLocation().hash
  useEffect(() => { if (hash === '#set-stamp') box.current?.scrollIntoView({ block: 'center' }) }, [hash])
  return (
    <section id="set-stamp" ref={box} className="card scard sec-stamp">
      <h2 className="ttl"><i><Icon name="stamp" /></i>{t('stamp.title')}</h2>
      <p className="note">{t('stamp.help')}</p>
      <div className="g2">
        <Slot title={t('stamp.stamp')} path={settings.stamp_path} busy={busy} onFile={upload('stamp')} onRemove={() => remove('stamp')} extra={<button type="button" className="btn ghost sm" disabled={busy} onClick={() => store('stamp', () => makeStamp(settings, settings.legal_name || ''))}>{t('stamp.make')}</button>} />
        <Slot title={t('stamp.signature')} path={settings.signature_path} busy={busy} onFile={upload('signature')} onRemove={() => remove('signature')} extra={<button type="button" className="btn ghost sm" disabled={busy} onClick={() => setPad(true)}>{t('stamp.draw')}</button>} />
      </div>
      <form className="fg" onSubmit={(e) => { e.preventDefault(); setErr(''); patch({ manager_name: name.trim() || null, operator_can_sign: ops }) }}>
        <label>{t('stamp.manager')}<input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
        <label>{t('stamp.operators')}<select value={ops ? '1' : '0'} onChange={(e) => setOps(e.target.value === '1')}><option value="1">{t('crud.yes')}</option><option value="0">{t('crud.no')}</option></select></label>
        <div className="row w">{msg && <span className="note" role="status">{msg}</span>}<button className="btn em" disabled={busy}>{t('common.save')}</button></div>
      </form>
      {err && <p className="errbox" role="alert">{err}</p>}
      {pad && <Pad onClose={() => setPad(false)} onDone={(c) => { setPad(false); store('signature', () => drawnInk(c)) }} />}
    </section>
  )
}

function Slot({ title, path, busy, onFile, onRemove, extra }: { title: string; path?: string | null; busy: boolean; onFile: (f: File) => void; onRemove: () => void; extra: ReactNode }) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => { let on = true; setUrl(null); storedImage('company-stamps', path).then((i) => on && setUrl(i?.data ?? null)); return () => { on = false } }, [path])
  return (
    <div className="slot">
      <b>{title}</b>
      <div className="logo-box paper">{url ? <img src={url} alt={title} /> : <span className="note">{t('stamp.none')}</span>}</div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
      <span className="acts"><button type="button" className="btn ghost sm" disabled={busy} onClick={() => input.current?.click()}>{t('stamp.import')}</button>{extra}{path && <button type="button" className="ib del" disabled={busy} onClick={onRemove} aria-label={`${t('logo.remove')} · ${title}`} title={t('logo.remove')}><Icon name="trash" size={18} /></button>}</span>
    </div>
  )
}

/** Signature au doigt, au stylet ou à la souris. */
function Pad({ onClose, onDone }: { onClose: () => void; onDone: (c: HTMLCanvasElement) => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLCanvasElement>(null), last = useRef<[number, number] | null>(null)
  const [some, setSome] = useState(false)
  const at = (e: PointerEvent<HTMLCanvasElement>): [number, number] => { const c = e.currentTarget, r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height] }
  const line = (a: [number, number], b: [number, number]) => { const g = ref.current!.getContext('2d')!; g.strokeStyle = '#152a6e'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(...a); g.lineTo(b[0] + 0.01, b[1]); g.stroke() }
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg" role="dialog" aria-modal="true" aria-label={t('stamp.draw')}>
        <h2>{t('stamp.draw')}</h2>
        <canvas ref={ref} className="pad" width={1000} height={420} aria-label={t('stamp.signature')}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); last.current = p; line(p, p); setSome(true) }}
          onPointerMove={(e) => { if (!last.current) return; const p = at(e); line(last.current, p); last.current = p }}
          onPointerUp={() => { last.current = null }} onPointerCancel={() => { last.current = null }} />
        <div className="row">
          <button type="button" className="btn ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="button" className="btn ghost" onClick={() => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setSome(false) }}>{t('stamp.clear')}</button>
          <button type="button" className="btn em" disabled={!some} onClick={() => onDone(ref.current!)}>{t('common.save')}</button>
        </div>
      </div>
    </div>
  )
}
