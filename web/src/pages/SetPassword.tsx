import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import Logo from '../components/Logo'
import { friendlyError } from '../lib/errors'

/** Après un lien d'invitation : la personne choisit son mot de passe (pour l'app mobile et le web). */
export default function SetPassword({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) setErr(friendlyError(error).message); else onDone()
  }
  return (
    <div className="login">
      <form className="card" onSubmit={submit}>
        <Logo />
        <h1>{t('pw.title')}</h1>
        <p className="note">{t('pw.hint')}</p>
        <label>{t('auth.password')}<input type="password" autoComplete="new-password" minLength={10} required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        {err && <p className="err">{err}</p>}
        <button className="btn em" disabled={busy}>{t('pw.save')}</button>
      </form>
    </div>
  )
}
