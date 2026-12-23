import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import Chip from '../components/Chip'
import PageHead from '../components/PageHead'

interface Ticket { id: string; subject: string; priority: string; status: string; created_at: string; ticket_messages: { id: string; body: string; is_staff: boolean; created_at: string }[] }

/** Tickets de support, côté société (et côté portail via la prop staff). */
export default function Support({ staff = false }: { staff?: boolean }) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Ticket[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [reply, setReply] = useState('')
  const load = async () => {
    const { data } = await supabase.from('support_tickets').select('*, ticket_messages(id, body, is_staff, created_at)').order('created_at', { ascending: false })
    setRows((data ?? []) as Ticket[])
  }
  useEffect(() => { load() }, [])
  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const { data } = await supabase.from('support_tickets').insert({ subject: String(f.get('subject')), priority: String(f.get('priority')) }).select('id').single()
    if (data) await supabase.from('ticket_messages').insert({ ticket_id: data.id, body: String(f.get('body')) })
    e.currentTarget.reset(); load()
  }
  const send = async (id: string, close = false) => {
    if (reply.trim()) await supabase.from('ticket_messages').insert({ ticket_id: id, body: reply.trim(), is_staff: staff })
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
          <div className="row"><button className="btn em">{t('support.send')}</button></div>
        </form>
      )}
      <div className="ogrid">
        {rows.map((k) => (
          <article key={k.id} className="card">
            <div className="hrow"><h3 style={{ margin: 0 }}>{k.subject}</h3><span className="acts"><Chip tone={k.priority === 'high' ? 'bad' : 'planned'}>{t(`prio.${k.priority}`)}</Chip><Chip tone={k.status === 'closed' ? 'delivered' : 'warn'}>{t(`tk.${k.status}`)}</Chip><button className="btn ghost sm" onClick={() => setOpen(open === k.id ? null : k.id)}>{t('support.reply')}</button></span></div>
            {open === k.id && (
              <div className="chat" style={{ marginTop: 10 }}>
                <div className="msgs">{[...k.ticket_messages].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((m) => <div key={m.id} className={`msg ${m.is_staff === staff ? 'user' : 'assistant'}`}>{m.is_staff && !staff ? `${t('support.staff')} : ` : ''}{m.body}</div>)}</div>
                <div className="chatf"><input value={reply} onChange={(e) => setReply(e.target.value)} maxLength={2000} /><button className="btn em" onClick={() => send(k.id)}>{t('support.send')}</button>{staff && <button className="btn ghost" onClick={() => send(k.id, true)}>{t('support.close')}</button>}</div>
              </div>
            )}
          </article>
        ))}
        {!rows.length && <p>{t('common.empty')}</p>}
      </div>
    </>
  )
}
