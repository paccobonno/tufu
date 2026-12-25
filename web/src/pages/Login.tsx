import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { LANGS } from '../lib/i18n'
import Logo from '../components/Logo'
import { friendlyError } from '../lib/errors'

const TITLE = { in: 'auth.title', up: 'auth.signup', forgot: 'auth.reset' } as const

export default function Login() {
  const { t, i18n } = useTranslation()
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>(() => (new URLSearchParams(window.location.search).has('signup') ? 'up' : 'in'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    if (mode === 'forgot') {
      // Même réponse que le compte existe ou non
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
      if (error && /rate|seconds/i.test(error.message)) setError(t('err.rate_limited'))
      else if (error) setError(friendlyError(error).message)
      else setSent(true)
    } else if (mode === 'in') {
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
        <Link to="/" className="homel" aria-label="TUFU"><Logo /></Link>
        <h1>{t(TITLE[mode])}</h1>
        {sent ? <p className="note">{t(mode === 'forgot' ? 'auth.resetSent' : 'auth.checkEmail')}</p> : (
          <>
            {mode === 'up' && <p className="note">{t('onb.trial')}</p>}
            <label>{t('auth.email')}<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            {mode === 'forgot' && <p className="note">{t('auth.resetHint')}</p>}
            {mode !== 'forgot' && <label>{t('auth.password')}<input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={mode === 'up' ? 10 : undefined} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>}
            {mode === 'up' && <small className="note">{t('auth.passwordHint')}</small>}
            {error && <p className="err">{error}</p>}
            <button className="btn em" disabled={busy}>{t(mode === 'in' ? 'auth.submit' : mode === 'up' ? 'auth.signup' : 'auth.resetSend')}</button>
          </>
        )}
        {mode === 'in' && <button type="button" className="lnk" onClick={() => { setMode('forgot'); setError(''); setSent(false) }}>{t('auth.forgot')}</button>}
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
