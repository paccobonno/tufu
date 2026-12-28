import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useProfile } from '../lib/session'

/** Question de satisfaction dans l'app (30 jours après l'ouverture, puis tous les 90 jours). */
export default function NpsCard() {
  const { t } = useTranslation()
  const company = useProfile().company_id
  const [show, setShow] = useState(false)
  const [score, setScore] = useState<number | null>(null)
  const [comment, setComment] = useState('')
  const [done, setDone] = useState('')
  useEffect(() => {
    (async () => {
      const { data: co } = await supabase.from('companies').select('created_at').eq('id', company).maybeSingle()
      if (!co || Date.now() - Date.parse(co.created_at) < 30 * 864e5) return
      const { data: last } = await supabase.from('feedback').select('created_at').eq('company_id', company).order('created_at', { ascending: false }).limit(1).maybeSingle()
      setShow(!last || Date.now() - Date.parse(last.created_at) > 90 * 864e5)
    })()
  }, [company])
  if (!show) return null
  if (done) return <div className="ann">{done}</div>
  const send = async () => {
    if (score == null) return
    await supabase.from('feedback').insert({ score, comment: comment.trim() || null })
    setDone(score <= 6 ? t('nps.low') : score >= 9 ? t('nps.high') : t('nps.thanks'))
  }
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <b>{t('nps.question')}</b>
      <div className="nps">{Array.from({ length: 11 }, (_, i) => <button key={i} aria-pressed={score === i} onClick={() => setScore(i)}>{i}</button>)}</div>
      {score != null && <div className="chatf" style={{ marginTop: 8 }}><input placeholder={t('nps.comment')} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} /><button className="btn em" onClick={send}>{t('support.send')}</button></div>}
    </div>
  )
}
