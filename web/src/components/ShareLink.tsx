import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Lien d'activation à transmettre au membre (copier ou WhatsApp). */
export default function ShareLink({ link, name, note, onClose }: { link: string; name: string; note: string; onClose: () => void }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true) } catch { /* copie manuelle */ } }
  const wa = `https://wa.me/?text=${encodeURIComponent(t('invite.waText', { name }) + '\n' + link)}`
  return (
    <>
      <p className="note">{note}</p>
      <input readOnly dir="ltr" value={link} onFocus={(e) => e.currentTarget.select()} style={{ width: '100%', minHeight: 44, border: '2px solid var(--line)', borderRadius: 10, padding: '0 10px', background: 'var(--bg)', color: 'var(--ink)', fontSize: 14 }} />
      <div className="row">
        <button type="button" className="btn ghost" onClick={copy}>{copied ? t('invite.copied') : t('invite.copy')}</button>
        <a className="btn em" href={wa} target="_blank" rel="noopener noreferrer">{t('invite.whatsapp')}</a>
        <button type="button" className="btn" onClick={onClose}>{t('common.close')}</button>
      </div>
    </>
  )
}
