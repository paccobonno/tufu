import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import Icon from './Icon'

/** Paramètres > Paiement en ligne : identifiants marchands CMI ou Stripe de la société. */
export default function PaymentAccount() {
  const { t } = useTranslation()
  const [st, setSt] = useState<{ provider: string; mode: string; enabled: boolean; configured: boolean } | null>(null)
  const [f, setF] = useState<Record<string, string | boolean>>({ provider: 'cmi', mode: 'test', enabled: false })
  const [msg, setMsg] = useState('')
  const call = async (body?: object) => {
    const { data, error } = await supabase.functions.invoke('payments-account', body ? { body } : { method: 'GET' })
    if (error || data?.error) { setMsg(String(data?.error ?? error?.message)); return }
    setSt(data); if (data) setF((x) => ({ ...x, provider: data.provider, mode: data.mode, enabled: data.enabled }))
  }
  useEffect(() => { call() }, [])
  const save = async (e: FormEvent) => { e.preventDefault(); await call(f); setMsg(t('settings.saved')); setF((x) => ({ provider: x.provider, mode: x.mode, enabled: x.enabled })) }
  const set = (k: string, v: string | boolean) => setF((x) => ({ ...x, [k]: v }))
  return (
    <form id="set-payments" className="card scard wide" onSubmit={save}>
      <h2 className="ttl"><i><Icon name="billing" /></i>{t('pay.online')}</h2>
      <p className="note">{t('pay.onlineHelp')} · {st?.configured ? t('pay.configured') : t('pay.notConfigured')}</p>
      <div className="fg">
        <label>{t('pay.provider')}<select value={String(f.provider)} onChange={(e) => set('provider', e.target.value)}><option value="cmi">CMI (MAD)</option><option value="stripe">Stripe</option></select></label>
        <label>{t('pay.mode')}<select value={String(f.mode)} onChange={(e) => set('mode', e.target.value)}><option value="test">{t('pay.test')}</option><option value="live">{t('pay.live')}</option></select></label>
        {f.provider === 'cmi' ? (
          <>
            <label>{t('pay.cmiClient')}<input autoComplete="off" value={String(f.cmi_client_id ?? '')} onChange={(e) => set('cmi_client_id', e.target.value)} /></label>
            <label>{t('pay.cmiKey')}<input type="password" autoComplete="new-password" value={String(f.cmi_store_key ?? '')} onChange={(e) => set('cmi_store_key', e.target.value)} /></label>
            <label className="w">{t('pay.cmiUrl')}<input type="url" value={String(f.cmi_gateway_url ?? '')} onChange={(e) => set('cmi_gateway_url', e.target.value)} /></label>
          </>
        ) : (
          <>
            <label>{t('pay.stripeKey')}<input type="password" autoComplete="new-password" value={String(f.stripe_secret_key ?? '')} onChange={(e) => set('stripe_secret_key', e.target.value)} /></label>
            <label>{t('pay.stripeHook')}<input type="password" autoComplete="new-password" value={String(f.stripe_webhook_secret ?? '')} onChange={(e) => set('stripe_webhook_secret', e.target.value)} /></label>
          </>
        )}
        <label className="w">{t('pay.enabled')}<select value={f.enabled ? '1' : '0'} onChange={(e) => set('enabled', e.target.value === '1')}><option value="0">{t('crud.no')}</option><option value="1">{t('crud.yes')}</option></select></label>
      </div>
      {msg && <p className="note">{msg}</p>}
      <div className="row"><button className="btn em">{t('common.save')}</button></div>
    </form>
  )
}
