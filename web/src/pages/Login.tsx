import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { LANGS } from '../lib/i18n'
import Logo from '../components/Logo'
import { friendlyError } from '../lib/errors'

export default function Login() {
  const { t, i18n } = useTranslation()
  const [mode, setMode] = useState<'in' | 'up'>(() => (new URLSearchParams(window.location.search).has('signup') ? 'up' : 'in'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    if (mode === 'in') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setError(t('auth.error'))
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
      if (error) setError(friendlyError(error).message)
      else if (!data.session) setSent(true) // confirmation par email activée
    }
    setBusy(false)
  }

  return (
    <div className="login">
      <form className="card" onSubmit={submit}>
        <Logo />
        <h1>{t(mode === 'in' ? 'auth.title' : 'auth.signup')}</h1>
        {sent ? <p className="note">{t('auth.checkEmail')}</p> : (
          <>
            {mode === 'up' && <p className="note">{t('onb.trial')}</p>}
            <label>{t('auth.email')}<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label>{t('auth.password')}<input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={mode === 'up' ? 10 : undefined} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {mode === 'up' && <small className="note">{t('auth.passwordHint')}</small>}
            {error && <p className="err">{error}</p>}
            <button className="btn em" disabled={busy}>{t(mode === 'in' ? 'auth.submit' : 'auth.signup')}</button>
          </>
        )}
        <button type="button" className="lnk" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(''); setSent(false) }}>
          {t(mode === 'in' ? 'auth.noAccount' : 'auth.haveAccount')}
        </button>
        <select aria-label={t('common.language')} value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
          {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
      </form>
    </div>
  )
}
