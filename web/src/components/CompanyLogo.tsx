import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import type { Settings } from '../lib/settings'
import Icon from './Icon'

/** Paramètres > Logo : image de la société imprimée en haut des factures PDF. */
export default function CompanyLogo({ settings, onSaved }: { settings: Settings; onSaved: () => void }) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const path = settings.logo_path ?? null

  useEffect(() => {
    if (!path) { setUrl(null); return }
    supabase.storage.from('company-logos').createSignedUrl(path, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null))
  }, [path])

  const upload = async (file: File) => {
    setErr(''); setMsg('')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { setErr(t('logo.badType')); return }
    if (file.size > 2 * 1024 * 1024) { setErr(t('logo.tooBig')); return }
    setBusy(true)
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    const p = `${settings.company_id}/logo-${Date.now()}.${ext}`
    const up = await supabase.storage.from('company-logos').upload(p, file, { contentType: file.type })
    if (up.error) { setBusy(false); setErr(friendlyError(up.error).message); return }
    const { error } = await supabase.from('company_settings').update({ logo_path: p }).eq('company_id', settings.company_id)
    if (path) await supabase.storage.from('company-logos').remove([path])
    setBusy(false)
    if (error) { setErr(friendlyError(error).message); return }
    setMsg(t('settings.saved')); onSaved()
  }
  const remove = async () => {
    if (!path) return
    setBusy(true)
    await supabase.storage.from('company-logos').remove([path])
    await supabase.from('company_settings').update({ logo_path: null }).eq('company_id', settings.company_id)
    setBusy(false); onSaved()
  }

  return (
    <section id="set-logo" className="card scard sec-logo">
      <h2 className="ttl"><i><Icon name="company" /></i>{t('logo.title')}</h2>
      <p className="note">{t('logo.help')}</p>
      <div className="logo-box">
        {url ? <img src={url} alt={t('logo.title')} /> : <span className="note">{t('logo.none')}</span>}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = '' }} />
      {err && <p className="errbox" role="alert">{err}</p>}
      {msg && <p className="note">{msg}</p>}
      <div className="row">
        {path && <button type="button" className="btn ghost" disabled={busy} onClick={remove}>{t('logo.remove')}</button>}
        <button type="button" className="btn em" disabled={busy} onClick={() => input.current?.click()}>{busy ? t('common.loading') : path ? t('logo.change') : t('logo.add')}</button>
      </div>
    </section>
  )
}
