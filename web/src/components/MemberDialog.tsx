import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import type { Profile, Role } from '../lib/session'
import ShareLink from './ShareLink'

const ROLES: Role[] = ['owner', 'operator', 'driver']

/** Modifie un membre : nom, email de connexion, accès et statut. Son propre accès reste verrouillé (règle en base). */
export default function MemberDialog({ member, self, onClose, onSaved }: {
  member: Profile; self: boolean; onClose: () => void; onSaved: (msg: string) => void
}) {
  const { t } = useTranslation()
  const [f, setF] = useState({ full_name: member.full_name, email: member.email ?? '', role: member.role, active: member.active })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [link, setLink] = useState('')

  const changeEmail = async (email: string): Promise<{ error?: string; link?: string }> => {
    if (self) {
      const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: window.location.origin })
      if (!error) return {}
      return { error: /already|registered|exists/i.test(error.message) ? t('invite.err.email_exists') : t('team.err.update_failed') }
    }
    const { data, error } = await supabase.functions.invoke('update-member', { body: { user_id: member.id, email } })
    const why = error ? await (error as { context?: Response }).context?.json?.().catch(() => null) : null
    const code = data?.error ?? why?.error ?? (error ? 'update_failed' : '')
    if (code) return { error: t([`team.err.${code}`, `invite.err.${code}`, 'team.err.update_failed']) }
    return { link: data?.link ?? undefined }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('')
    const patch: Partial<Profile> = {}
    const name = f.full_name.trim(), email = f.email.trim().toLowerCase()
    if (name !== member.full_name) patch.full_name = name
    if (!self && f.role !== member.role) patch.role = f.role
    if (!self && f.active !== member.active) patch.active = f.active
    // L'email d'abord : s'il est refusé, rien d'autre n'est enregistré.
    const mailChanged = !!email && email !== (member.email ?? '').toLowerCase()
    let newLink = ''
    if (mailChanged) {
      const r = await changeEmail(email)
      if (r.error) { setErr(r.error); setBusy(false); return }
      newLink = r.link ?? ''
    }
    if (Object.keys(patch).length) {
      const { data, error } = await supabase.from('profiles').update(patch).eq('id', member.id).select('id')
      if (error || !data?.length) { setErr(error ? friendlyError(error).message : t('err.forbidden')); setBusy(false); if (newLink) setLink(newLink); return }
    }
    setBusy(false)
    onSaved(self && mailChanged ? t('team.confirmEmail') : t('team.saved'))
    if (newLink) setLink(newLink); else onClose()
  }

  if (link) return (
    <div className="ov">
      <div className="dlg">
        <h2>{t('team.newLink')}</h2>
        {err && <p className="err">{err}</p>}
        <ShareLink link={link} name={f.full_name} note={t('invite.share')} onClose={onClose} />
      </div>
    </div>
  )
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="dlg" onSubmit={submit}>
        <h2>{t('team.edit')}</h2>
        <div className="fg">
          <label className="w">{t('team.name')}<input required maxLength={60} value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></label>
          <label className="w">{t('s.email')}<input type="email" required={!!member.email} maxLength={80} dir="ltr" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label>{t('team.role')}
            <select value={f.role} disabled={self} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
              {ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
            </select>
          </label>
          <label>{t('f.status')}
            <select value={f.active ? '1' : '0'} disabled={self} onChange={(e) => setF({ ...f, active: e.target.value === '1' })}>
              <option value="1">{t('team.active')}</option><option value="0">{t('team.inactive')}</option>
            </select>
          </label>
        </div>
        <p className="note">{self ? t('team.selfHint') : `${t(`role.${f.role}Desc`)} ${t('team.emailHint')}`}</p>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row"><button type="button" className="btn ghost" onClick={onClose}>{t('common.cancel')}</button><button className="btn em" disabled={busy}>{t('common.save')}</button></div>
      </form>
    </div>
  )
}
