import { day } from '../lib/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'

interface Doc { id: string; kind: string; path: string; created_at: string; url?: string }

/** Documents photographiés par le chauffeur pour une mission (bons, CMR, tickets…). */
export default function MissionDocsDialog({ missionId, title, onClose }: { missionId: string; title: string; onClose: () => void }) {
  const { t } = useTranslation()
  const [docs, setDocs] = useState<Doc[] | null>(null)
  const [sig, setSig] = useState<string | null>(null)
  const [view, setView] = useState<Doc | null>(null)
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('mission_documents').select('id, kind, path, created_at').eq('mission_id', missionId).order('created_at', { ascending: false })
      const rows = (data ?? []) as Doc[]
      if (rows.length) {
        const { data: s } = await supabase.storage.from('mission-docs').createSignedUrls(rows.map((r) => r.path), 3600)
        rows.forEach((r, i) => { r.url = s?.[i]?.signedUrl ?? undefined })
      }
      setDocs(rows)
      const { data: m } = await supabase.from('missions').select('signature_path').eq('id', missionId).maybeSingle()
      if (m?.signature_path) {
        const { data: su } = await supabase.storage.from('signatures').createSignedUrl(m.signature_path, 3600)
        setSig(su?.signedUrl ?? null)
      }
    })()
  }, [missionId])
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg" style={{ width: 'min(760px,100%)' }}>
        <h2>{t('docs.title')} · {title}</h2>
        {docs === null ? <p className="note">{t('common.loading')}</p> : !docs.length && !sig ? <p className="note">{t('docs.none')}</p> : (
          <div className="dgrid">
            {sig && <figure><a href={sig} target="_blank" rel="noopener noreferrer"><img src={sig} alt={t('docs.signature')} style={{ background: '#fff', objectFit: 'contain' }} /></a><figcaption>{t('docs.signature')}</figcaption></figure>}
            {docs.map((d) => (
              <figure key={d.id}>
                <button className="lnk" onClick={() => setView(d)}>{d.url ? <img src={d.url} alt={t(`docs.kind.${d.kind}`)} loading="lazy" /> : <span className="note">—</span>}</button>
                <figcaption>{t(`docs.kind.${d.kind}`)} · {day(d.created_at)}</figcaption>
              </figure>
            ))}
          </div>
        )}
        <div className="row"><button className="btn" onClick={onClose}>{t('common.close')}</button></div>
      </div>
      {view && (
        <div className="ov" style={{ zIndex: 1001 }} onClick={() => setView(null)}>
          <figure style={{ margin: 0, textAlign: 'center' }}>
            <img src={view.url} alt="" style={{ maxWidth: '94vw', maxHeight: '84vh', borderRadius: 12 }} />
            <figcaption style={{ color: '#fff', marginTop: 8 }}>{t(`docs.kind.${view.kind}`)} · <a style={{ color: '#fff' }} href={view.url} target="_blank" rel="noopener noreferrer">{t('docs.open')}</a></figcaption>
          </figure>
        </div>
      )}
    </div>
  )
}
