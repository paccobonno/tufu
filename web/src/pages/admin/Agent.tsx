import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import PageHead from '../../components/PageHead'

interface Msg { role: 'user' | 'assistant'; content: string }
interface Prop { id: string; summary: string; state?: 'done' | 'cancelled' }

export default function Agent() {
  const { t, i18n } = useTranslation()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [props, setProps] = useState<Prop[]>([])
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollTo(0, box.current.scrollHeight) }, [msgs, busy])

  const ask = async (e: FormEvent) => {
    e.preventDefault()
    if (!q.trim() || busy) return
    const next = [...msgs, { role: 'user' as const, content: q.trim() }]
    setMsgs(next); setQ(''); setBusy(true)
    const { data, error } = await supabase.functions.invoke('admin-agent', { body: { messages: next, lang: i18n.language } })
    setBusy(false)
    if (error || data?.error) { setMsgs([...next, { role: 'assistant', content: String(data?.error ?? error?.message) }]); return }
    setMsgs([...next, { role: 'assistant', content: data.text }])
    setProps((p) => [...p, ...(data.proposals ?? [])])
  }
  const decide = async (id: string, ok: boolean) => {
    const { data, error } = await supabase.functions.invoke('admin-agent', { body: ok ? { confirm: id } : { cancel: id } })
    setProps((p) => p.map((x) => (x.id === id ? { ...x, state: ok ? 'done' : 'cancelled' } : x)))
    if (ok) setMsgs((m) => [...m, { role: 'assistant', content: `✓ ${t('agent.done')}${data?.result && data.result !== 'ok' ? ` · ${data.result}` : ''}${error ? ` · ${error.message}` : ''}` }])
  }
  return (
    <>
      <PageHead title={t('admin.agent')} sub={t('agent.safe')} />
      <div className="card chat">
        <div className="msgs" ref={box}>
          {msgs.map((m, i) => <div key={i} className={`msg ${m.role}`}>{m.content}</div>)}
          {busy && <div className="msg assistant">…</div>}
        </div>
        {props.filter((p) => !p.state).map((p) => (
          <div key={p.id} className="pa"><b>{t('agent.toConfirm')}</b><span>{p.summary}</span>
            <span className="acts"><button className="btn em sm" onClick={() => decide(p.id, true)}>{t('admin.confirm')}</button><button className="btn ghost sm" onClick={() => decide(p.id, false)}>{t('agent.cancel')}</button></span></div>
        ))}
        <form className="chatf" onSubmit={ask}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('agent.placeholder')} maxLength={1000} disabled={busy} /><button className="btn em" disabled={busy}>{t('agent.send')}</button></form>
      </div>
    </>
  )
}
