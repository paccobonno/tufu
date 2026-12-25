import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import { LEGAL_FIELDS } from '../landing/legalFields'

/** Portail : identité affichée dans les mentions légales. Les pages publiques apparaissent dès que nom, adresse et email sont remplis. */
export default function LegalForm() {
  const { t } = useTranslation()
  const [f, setF] = useState<Record<string, string> | null>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => { supabase.from('platform_settings').select('legal').single().then(({ data }) => setF((data?.legal as Record<string, string>) ?? {})) }, [])
  if (!f) return null
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const legal = Object.fromEntries(LEGAL_FIELDS.map((k) => [k, (f[k] ?? '').trim()]).filter(([, v]) => v))
    const { error } = await supabase.from('platform_settings').update({ legal }).eq('id', true)
    setMsg(error ? friendlyError(error).message : t('settings.saved'))
  }
  const online = !!(f.name?.trim() && f.address?.trim() && f.email?.trim())
  return (
    <form className="card" style={{ marginTop: 16 }} onSubmit={save}>
      <h2>{t('legal.formTitle')}</h2>
      <p className="note">{t('legal.formHelp')}</p>
      <div className="fg" style={{ marginTop: 12 }}>
        {LEGAL_FIELDS.map((k) => (
          <label key={k} className={k === 'address' ? 'w' : undefined}>{t(`legal.${k}`)}<input type={k === 'email' ? 'email' : 'text'} maxLength={200} value={f[k] ?? ''} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setMsg('') }} /></label>
        ))}
      </div>
      {msg && <p className="note" role="status">{msg}</p>}
      <div className="row">{online && <a className="btn ghost" href="/mentions-legales" target="_blank" rel="noopener noreferrer">{t('legal.see')}</a>}<button className="btn em">{t('common.save')}</button></div>
    </form>
  )
}
