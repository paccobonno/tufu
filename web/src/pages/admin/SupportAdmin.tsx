import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import PageHead from '../../components/PageHead'
import Support from '../Support'

export default function SupportAdmin() {
  const { t } = useTranslation()
  const [ann, setAnn] = useState<{ id: string; title: string; body: string; audience: string }[]>([])
  const load = async () => setAnn(((await supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(20)).data ?? []) as typeof ann)
  useEffect(() => { load() }, [])
  const publish = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, f = new FormData(form)
    await supabase.from('announcements').insert({ title: f.get('title'), body: f.get('body'), audience: f.get('audience') })
    await supabase.from('audit_log').insert({ action: 'announcement', details: { title: f.get('title') } })
    form.reset(); load()
  }
  return (
    <>
      <PageHead title={t('admin.support')} />
      <Support staff />
      <form className="card" style={{ marginTop: 16 }} onSubmit={publish}>
        <h2>{t('ann.send')}</h2>
        <div className="fg">
          <label className="w">{t('ann.title')}<input name="title" required maxLength={80} /></label>
          <label className="w">{t('support.message')}<textarea name="body" required maxLength={500} /></label>
          <label>{t('ann.audience')}<select name="audience">{['all', 'MA', 'intl'].map((a) => <option key={a} value={a}>{t(`ann.${a}`)}</option>)}</select></label>
        </div>
        <div className="row"><button className="btn em">{t('ann.send')}</button></div>
        {ann.map((a) => <p key={a.id} className="note"><b>{a.title}</b> · {a.body} · {t(`ann.${a.audience}`)}</p>)}
      </form>
    </>
  )
}
