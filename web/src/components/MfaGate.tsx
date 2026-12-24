import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'

/** Le portail exige la double authentification (TOTP). La base vérifie aussi aal2 dans is_platform_admin() pour toute donnée du portail. */
export default function MfaGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [level, setLevel] = useState<'checking' | 'ok' | 'verify' | 'enroll'>('checking')
  const [factorId, setFactorId] = useState('')
  const [qr, setQr] = useState('')
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (data?.currentLevel === 'aal2') return setLevel('ok')
      const { data: f } = await supabase.auth.mfa.listFactors()
      const totp = f?.totp?.find((x) => x.status === 'verified')
      if (totp) { setFactorId(totp.id); setLevel('verify'); return }
      // Supprime les inscriptions TOTP abandonnées (QR code jamais validé) avant d'en créer une nouvelle
      for (const x of f?.all ?? []) if (x.factor_type === 'totp' && x.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: x.id })
      const { data: e, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `TUFU ${Date.now()}` })
      if (error || !e) { setErr(error?.message ?? ''); setLevel('enroll'); return }
      setFactorId(e.id); setQr(e.totp.qr_code); setLevel('enroll')
    })()
  }, [])

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() })
    if (error) { setErr(t('mfa.wrong')); return }
    await supabase.auth.refreshSession()
    setLevel('ok')
  }

  if (level === 'ok') return <>{children}</>
  if (level === 'checking') return <p className="center">{t('common.loading')}</p>
  return (
    <div className="login"><form className="card" onSubmit={submit} style={{ maxWidth: 420 }}>
      <h1>{t('mfa.title')}</h1>
      <p>{level === 'enroll' ? t('mfa.enroll') : t('mfa.verify')}</p>
      {/* Le QR code est une image SVG générée par Supabase (data:) */}
      {level === 'enroll' && qr.startsWith('data:image/') && <img src={qr} alt="QR" width={200} height={200} style={{ background: '#fff', borderRadius: 12 }} />}
      <label>{t('mfa.code')}<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} /></label>
      {err && <p className="err">{err}</p>}
      <button className="btn em">{t('mfa.submit')}</button>
    </form></div>
  )
}
