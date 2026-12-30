import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { usePaged } from '../lib/paged'
import { day } from '../lib/i18n'
import { useProfile } from '../lib/session'
import Chip from '../components/Chip'
import PageHead from '../components/PageHead'
import { friendlyError } from '../lib/errors'

interface Ticket { id: string; subject: string; priority: string; status: string; created_at: string; companies?: { name: string } | null; ticket_messages: { id: string; body: string; is_staff: boolean; created_at: string }[] }

/** Tickets de support, côté société (et côté portail via la prop staff). */
export default function Support({ staff = false }: { staff?: boolean }) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Ticket[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [reply, setReply] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const company = useProfile()?.company_id // absent dans le portail pour un administrateur sans société
  const load = async () => {
    const q = supabase.from('support_tickets').select('*, companies(name), ticket_messages(id, body, is_staff, created_at)')
    // Dans l'espace société, seulement ses tickets : un administrateur TUFU a aussi le droit de lire ceux des autres
    const { data } = await (staff ? q : q.eq('company_id', company)).order('created_at', { ascending: false })
    setRows((data ?? []) as Ticket[])
  }
  const list = usePaged(rows, staff ? (k) => [k.subject, k.companies?.name] : (k) => [k.subject], '', { of: (k) => k.status, keys: ['open', 'pending', 'closed'], label: (k) => t(`tk.${k}`) })
  useEffect(() => {
    load()
    const ch = supabase.channel(`support-${staff}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets' }, () => { load() })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ticket_messages' }, () => { load() }).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [staff, company]) // eslint-disable-line react-hooks/exhaustive-deps
  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget, f = new FormData(form)
    setBusy(true); setErr('')
    const { data, error } = await supabase.from('support_tickets').insert({ subject: String(f.get('subject')), priority: String(f.get('priority')) }).select('id').single()
    const sent = data ? await supabase.from('ticket_messages').insert({ ticket_id: data.id, body: String(f.get('body')) }) : null
    setBusy(false)
    if (error || sent?.error) setErr(friendlyError(error ?? sent?.error).message); else form.reset()
    load()
  }
  const send = async (id: string, close = false) => {
    if (!reply.trim() && !close) return
    if (reply.trim()) {
      const { error } = await supabase.from('ticket_messages').insert({ ticket_id: id, body: reply.trim(), is_staff: staff })
      if (error) { setErr(friendlyError(error).message); return }
    }
    setErr('')
    if (close || staff) await supabase.from('support_tickets').update({ status: close ? 'closed' : 'pending' }).eq('id', id)
    setReply(''); load()
  }
  return (
    <>
      {!staff && <PageHead title={t('nav.support')} />}
      {!staff && (
        <form className="card" onSubmit={create} style={{ marginBottom: 16 }}>
          <h2>{t('support.new')}</h2>
          <div className="fg">
            <label className="w">{t('support.subject')}<input name="subject" required maxLength={120} /></label>
            <label className="w">{t('support.message')}<textarea name="body" required maxLength={2000} /></label>
            <label>{t('support.priority')}<select name="priority" defaultValue="normal">{['low', 'normal', 'high'].map((p) => <option key={p} value={p}>{t(`prio.${p}`)}</option>)}</select></label>
          </div>
          <div className="row"><button className="btn em" disabled={busy}>{t('support.send')}</button></div>
        </form>
      )}
      {err && <p className="errbox" role="alert">{err}</p>}
      {list.tools}
      <div className="ogrid">
        {list.view.map((k) => (
          <article key={k.id} className="card">
            <div className="hrow"><div><h3 style={{ margin: 0 }}>{k.subject}</h3><small className="note">{staff && k.companies?.name && <><bdi>{k.companies.name}</bdi> · </>}<bdi>{day(k.created_at)}</bdi></small></div><span className="acts"><Chip tone={k.priority === 'high' ? 'bad' : 'planned'}>{t(`prio.${k.priority}`)}</Chip><Chip tone={k.status === 'closed' ? 'delivered' : 'warn'}>{t(`tk.${k.status}`)}</Chip><button className="btn ghost sm" onClick={() => { setOpen(open === k.id ? null : k.id); setReply('') }}>{t('support.reply')}</button></span></div>
            {open === k.id && (
              <div className="chat" style={{ marginTop: 10 }}>
                <div className="msgs">{[...k.ticket_messages].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((m) => <div key={m.id} className={`msg ${m.is_staff === staff ? 'user' : 'assistant'}`}>{m.is_staff && !staff ? `${t('support.staff')} : ` : ''}{m.body}</div>)}</div>
                <div className="chatf"><input value={reply} onChange={(e) => setReply(e.target.value)} maxLength={2000} /><button className="btn em" onClick={() => send(k.id)}>{t('support.send')}</button>{staff && <button className="btn ghost" onClick={() => send(k.id, true)}>{t('support.close')}</button>}</div>
              </div>
            )}
          </article>
        ))}
        {!list.view.length && <p>{list.none}</p>}
      </div>
      {list.pager}
    </>
  )
}
