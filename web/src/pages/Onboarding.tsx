import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import Logo from '../components/Logo'
import { friendlyError } from '../lib/errors'

/** Premier accès d'un compte sans société : création de la société, le compte en devient propriétaire. */
export default function Onboarding({ onDone }: { onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setError('')
    const { error } = await supabase.rpc('register_company', {
      p_company: f.get('company'), p_full_name: f.get('name'), p_phone: f.get('phone'),
      p_country: f.get('country'), p_locale: i18n.language,
    })
    setBusy(false)
    if (error) setError(friendlyError(error).message); else onDone()
  }
  return (
    <div className="login">
      <form className="card" onSubmit={submit}>
        <Logo />
        <h1>{t('onb.title')}</h1>
        <p className="note">{t('onb.trial')}</p>
        <label>{t('onb.company')}<input name="company" required minLength={2} maxLength={120} autoComplete="organization" /></label>
        <label>{t('onb.name')}<input name="name" required minLength={2} maxLength={120} autoComplete="name" /></label>
        <label>{t('onb.phone')}<input name="phone" type="tel" dir="ltr" maxLength={40} autoComplete="tel" /></label>
        <label>{t('onb.country')}
          <select name="country" defaultValue="MA">
            <option value="MA">{t('onb.ma')}</option><option value="FR">{t('onb.fr')}</option>
            <option value="ES">{t('onb.es')}</option><option value="SN">{t('onb.sn')}</option><option value="OTHER">{t('onb.other')}</option>
          </select>
        </label>
        {error && <p className="err">{error}</p>}
        <button className="btn em" disabled={busy}>{t('onb.submit')}</button>
        <button type="button" className="lnk" onClick={() => supabase.auth.signOut()}>{t('auth.logout')}</button>
      </form>
    </div>
  )
}
