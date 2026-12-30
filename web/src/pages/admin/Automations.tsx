import { dateTime } from '../../lib/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { usePaged } from '../../lib/paged'
import Chip from '../../components/Chip'
import Icon from '../../components/Icon'
import PageHead from '../../components/PageHead'

interface WF { key: string; enabled: boolean; steps: number[]; channel: string }
interface Tpl { workflow: string; lang: string; subject: string; body: string }
interface Log { id: string; workflow: string | null; channel: string; to_address: string; status: string; error: string | null; created_at: string }

export default function Automations() {
  const { t } = useTranslation()
  const [wfs, setWfs] = useState<WF[]>([])
  const [tpls, setTpls] = useState<Tpl[]>([])
  const [log, setLog] = useState<Log[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [lang, setLang] = useState('fr')
  const [msg, setMsg] = useState('')
  const load = async () => {
    setWfs(((await supabase.from('automation_workflows').select('*').order('key')).data ?? []) as WF[])
    setTpls(((await supabase.from('email_templates').select('*')).data ?? []) as Tpl[])
    setLog(((await supabase.from('message_log').select('*').order('created_at', { ascending: false }).limit(30)).data ?? []) as Log[])
  }
  useEffect(() => { load() }, [])
  const toggle = async (w: WF) => { await supabase.from('automation_workflows').update({ enabled: !w.enabled }).eq('key', w.key); load() }
  const tpl = tpls.find((x) => x.workflow === sel && x.lang === lang)
  const setTpl = (patch: Partial<Tpl>) => setTpls((all) => all.map((x) => (x === tpl ? { ...x, ...patch } : x)))
  const save = async () => { if (!tpl) return; const { error } = await supabase.from('email_templates').update({ subject: tpl.subject, body: tpl.body }).eq('workflow', tpl.workflow).eq('lang', tpl.lang); setMsg(error ? error.message : t('settings.saved')) }
  const logs = usePaged(log, null, '', { of: (l) => (l.status === 'sent' ? 'sent' : 'failed'), keys: ['sent', 'failed'], label: (k) => t(`wf.st.${k}`) })
  return (
    <>
      <PageHead title={t('admin.automations')} />
      <div className="g2">
        <div className="ogrid">
          {wfs.map((w) => (
            <article key={w.key} className={`card oc${sel === w.key ? ' sel' : ''}`}>
              <div className={`oi${w.enabled ? ' em' : ''}`}><Icon name="mail" size={20} /></div>
              <div><h3><button className="lnk" onClick={() => setSel(w.key)}>{t(`wf.${w.key}`)}</button></h3><p>{t('wf.steps')} : {w.steps.map((d) => (d < 0 ? `J${d}` : `J+${d}`)).join(' → ')} · {w.channel}</p></div>
              <button className="btn ghost sm" onClick={() => toggle(w)}>{w.enabled ? t('wf.enabled') : t('crud.no')}</button>
            </article>
          ))}
        </div>
        <div className="card">
          {sel ? (
            <>
              <h2>{t(`wf.${sel}`)}</h2>
              <div className="tabs">{['fr', 'ar', 'en', 'es'].map((l) => <button key={l} aria-selected={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}</div>
              {tpl && (
                <div className="fg">
                  <label className="w">{t('wf.subject')}<input dir={lang === 'ar' ? 'rtl' : 'ltr'} value={tpl.subject} onChange={(e) => setTpl({ subject: e.target.value })} /></label>
                  <label className="w">{t('wf.body')}<textarea dir={lang === 'ar' ? 'rtl' : 'ltr'} rows={8} value={tpl.body} onChange={(e) => setTpl({ body: e.target.value })} /></label>
                  <p className="note w">{t('wf.vars', { interpolation: { prefix: '[[', suffix: ']]' } })}</p>
                  <div className="row w"><button className="btn em" onClick={save}>{t('common.save')}</button></div>
                  {msg && <p className="note w">{msg}</p>}
                </div>
              )}
            </>
          ) : null}
          <h2 style={{ marginTop: 16 }}>{t('wf.log')}</h2>
          {logs.tools}
          <table className="stack"><tbody>
            {logs.view.map((l) => <tr key={l.id}><td>{dateTime(l.created_at)}</td><td>{l.workflow ? t(`wf.${l.workflow}`) : '—'}</td><td dir="ltr">{l.to_address}</td><td><Chip tone={l.status === 'sent' ? 'ok' : 'bad'}>{l.status === 'sent' ? '✓' : l.error ?? '✗'}</Chip></td></tr>)}
            {!logs.view.length && <tr><td>{logs.none}</td></tr>}
          </tbody></table>
          {logs.pager}
        </div>
      </div>
    </>
  )
}
