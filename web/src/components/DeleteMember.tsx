import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/session'

/** Suppression d'un membre, confirmée par le mot de passe du propriétaire (vérifié par le serveur). */
export default function DeleteMember({ member, onClose, onDone }: { member: Profile; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const [password, setPassword] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('')
    const { data, error } = await supabase.functions.invoke('delete-member', { body: { user_id: member.id, password } })
    const why = error ? await (error as { context?: Response }).context?.json?.().catch(() => null) : null
    const code = data?.error ?? why?.error ?? (error ? 'delete_failed' : '')
    setBusy(false)
    if (code) { setPassword(''); setErr(t([`team.err.${code}`, `err.${code}`, 'team.err.delete_failed'])); return }
    onDone(); onClose()
  }
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="dlg sm" onSubmit={submit}>
        <h2>{t('team.deleteTitle', { name: member.full_name })}</h2>
        <p>{t('team.deleteText')}</p>
        {member.role === 'driver' && <p>{t('team.deleteDriver')}</p>}
        <input type="text" autoComplete="username" value="" readOnly hidden />
        <label>{t('team.yourPassword')}<input type="password" autoComplete="current-password" required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row"><button type="button" className="btn ghost" onClick={onClose}>{t('common.cancel')}</button><button className="btn danger" disabled={busy || !password}>{busy ? t('common.loading') : t('team.delete')}</button></div>
      </form>
    </div>
  )
}
