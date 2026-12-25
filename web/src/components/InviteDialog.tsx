import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'

/** Donne un accès à l'app : crée le compte et affiche un lien d'activation à transmettre (WhatsApp, copier). */
export default function InviteDialog({ role, fullName = '', driverId, onClose, onDone }: {
  role: 'owner' | 'operator' | 'driver'; fullName?: string; driverId?: string; onClose: () => void; onDone?: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(fullName)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [res, setRes] = useState<{ link: string; emailed: boolean } | null>(null)
  const [copied, setCopied] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('')
    const { data, error } = await supabase.functions.invoke('invite-member', { body: { email, full_name: name, role, driver_id: driverId } })
    setBusy(false)
    // en cas de refus, le motif est dans la réponse de la fonction
    const why = error ? await (error as { context?: Response }).context?.json?.().catch(() => null) : null
    const code = data?.error ?? why?.error ?? (error ? 'invite_failed' : '')
    if (code) { setErr(t(`invite.err.${code}`, { defaultValue: String(code) })); return }
    setRes({ link: data.link, emailed: !!data.emailed }); onDone?.()
  }
  const copy = async () => { try { await navigator.clipboard.writeText(res!.link); setCopied(true) } catch { /* copie manuelle */ } }
  const wa = res ? `https://wa.me/?text=${encodeURIComponent(t('invite.waText', { name }) + '\n' + res.link)}` : ''

  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      {!res ? (
        <form className="dlg" onSubmit={submit}>
          <h2>{t(`invite.title.${role}`)}</h2>
          <p className="note">{t('invite.how')}</p>
          <div className="fg">
            <label className="w">{t('team.name')}<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="w">{t('s.email')}<input type="email" required maxLength={80} dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          </div>
          {err && <p className="err">{err}</p>}
          <div className="row"><button type="button" className="btn ghost" onClick={onClose}>{t('common.cancel')}</button><button className="btn em" disabled={busy}>{t('invite.create')}</button></div>
        </form>
      ) : (
        <div className="dlg">
          <h2>{t('invite.ready')}</h2>
          <p className="note">{res.emailed ? t('invite.emailed') : t('invite.share')}</p>
          <input readOnly dir="ltr" value={res.link} onFocus={(e) => e.currentTarget.select()} style={{ width: '100%', minHeight: 44, border: '2px solid var(--line)', borderRadius: 10, padding: '0 10px', background: 'var(--bg)', color: 'var(--ink)', fontSize: 14 }} />
          <div className="row">
            <button className="btn ghost" onClick={copy}>{copied ? t('invite.copied') : t('invite.copy')}</button>
            <a className="btn em" href={wa} target="_blank" rel="noopener noreferrer">{t('invite.whatsapp')}</a>
            <button className="btn" onClick={onClose}>{t('common.close')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
