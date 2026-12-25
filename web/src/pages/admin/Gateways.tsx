import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import Chip from '../../components/Chip'
import PageHead from '../../components/PageHead'

interface Status {
  cmi: { configured: boolean; mode: string; client_id: string; gateway_url: string; callback_url: string; signature: string }
  stripe: { configured: boolean; mode: string; webhook_secret_set: boolean; webhook_url: string; events: string[] }
  messaging: { email: boolean; whatsapp: boolean }
  agent: { claude: boolean; github: boolean }
}

export default function Gateways() {
  const { t } = useTranslation()
  const [s, setS] = useState<Status | null>(null)
  const [test, setTest] = useState<Record<string, string>>({})
  const [err, setErr] = useState('')
  const [card, setCard] = useState<boolean | null>(null)
  const [cardMsg, setCardMsg] = useState('')
  useEffect(() => { supabase.from('platform_settings').select('card_payments').single().then(({ data }) => setCard(!!data?.card_payments)) }, [])
  const toggleCard = async () => {
    const v = !card
    const { error } = await supabase.from('platform_settings').update({ card_payments: v }).eq('id', true)
    if (error) setCardMsg(error.message); else { setCard(v); setCardMsg(t('settings.saved')) }
  }
  useEffect(() => { supabase.functions.invoke('gateway-status', { method: 'GET' }).then(({ data, error }) => (error || data?.error ? setErr(String(data?.error ?? error?.message)) : setS(data.status))) }, [])
  const run = async (which: 'cmi' | 'stripe' | 'email') => {
    const { data } = await supabase.functions.invoke('gateway-status', { body: { test: which } })
    setTest((x) => ({ ...x, [which]: data?.test ? `${data.test.ok ? '✓' : '✗'} ${data.test.ms} ms · ${data.test.detail}` : String(data?.error) }))
  }
  if (err) return <p className="err">{err}</p>
  if (!s) return <p className="note">{t('common.loading')}</p>
  const row = (l: string, v: string) => <div className="kvr"><span>{l}</span><b dir="ltr" className="mono">{v}</b></div>
  const st = (ok: boolean, mode?: string) => <Chip tone={ok ? (mode === 'live' ? 'ok' : 'warn') : 'bad'}>{ok ? `${t('gw.configured')}${mode ? ` · ${mode}` : ''}` : t('gw.missing')}</Chip>
  return (
    <>
      <PageHead title={t('admin.gateways')} sub={t('gw.howto')} />
      <div className="sgrid">
        <article className="card wide"><h2 className="hrow">{t('card.title')} <Chip tone={card ? 'ok' : 'bad'}>{card ? t('card.on') : t('card.off')}</Chip></h2>
          <p className="note">{t('card.help')}</p>
          <div className="row" style={{ justifyContent: 'flex-start' }}>
            <button className={`btn sm ${card ? 'ghost' : 'em'}`} disabled={card === null} onClick={toggleCard}>{card ? t('card.disable') : t('card.enable')}</button>
            {cardMsg && <span className="note">{cardMsg}</span>}
          </div>
        </article>
        <article className="card"><h2 className="hrow">CMI {st(s.cmi.configured, s.cmi.mode)}</h2>
          {row('clientid', s.cmi.client_id || '—')}{row('URL', s.cmi.gateway_url)}{row(t('gw.callback'), s.cmi.callback_url)}{row('Signature', s.cmi.signature)}
          <div className="row" style={{ justifyContent: 'flex-start' }}><button className="btn em sm" onClick={() => run('cmi')}>{t('gw.test')}</button></div>{test.cmi && <p className="note mono">{test.cmi}</p>}
        </article>
        <article className="card"><h2 className="hrow">Stripe {st(s.stripe.configured, s.stripe.mode)}</h2>
          {row(t('gw.webhook'), s.stripe.webhook_url)}{row('Webhook secret', s.stripe.webhook_secret_set ? '✓' : '—')}{row('Events', s.stripe.events.join(' · '))}
          <div className="row" style={{ justifyContent: 'flex-start' }}><button className="btn em sm" onClick={() => run('stripe')}>{t('gw.test')}</button></div>{test.stripe && <p className="note mono">{test.stripe}</p>}
        </article>
        <article className="card"><h2>{t('gw.services')}</h2>
          <div className="kvr"><span>Email (Resend)</span>{st(s.messaging.email)}</div>
          <div className="kvr"><span>WhatsApp Cloud API</span>{st(s.messaging.whatsapp)}</div>
          <div className="kvr"><span>Claude API</span>{st(s.agent.claude)}</div>
          <div className="kvr"><span>GitHub (Claude Code)</span>{st(s.agent.github)}</div>
          <div className="row" style={{ justifyContent: 'flex-start' }}><button className="btn em sm" disabled={!s.messaging.email} onClick={() => run('email')}>{t('gw.testEmail')}</button></div>{test.email && <p className="note mono">{test.email}</p>}
        </article>
      </div>
    </>
  )
}
