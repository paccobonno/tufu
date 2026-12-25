import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGS } from '../lib/i18n'
import { LogoMark } from '../components/Logo'
import { anonRpc } from './api'
import { LEGAL_FIELDS, type Legal } from './legalFields'

const PRIVACY = ['who', 'data', 'why', 'gps', 'where', 'keep', 'cookies', 'rights'] as const

/** Mentions légales et confidentialité. Rien n'est affiché tant que l'éditeur n'a pas renseigné son identité dans le portail. */
export default function LegalPage({ page }: { page: 'legal' | 'privacy' }) {
  const { t, i18n } = useTranslation()
  const [l, setL] = useState<Legal | null | undefined>(undefined)
  useEffect(() => { anonRpc<Legal>('public_legal').then(setL).catch(() => setL(null)) }, [])
  useEffect(() => { document.title = `TUFU, ${t(`legal.${page}`)}` }, [t, page, i18n.language])
  return (
    <div className="lp">
      <header className="lp-top">
        <a className="lp-logo" href="/accueil" aria-label="TUFU"><LogoMark /><span>TUFU</span></a>
        <select style={{ marginInlineStart: 'auto' }} aria-label={t('common.language')} value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>{LANGS.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}</select>
      </header>
      <main className="lp-doc">
        <h1>{t(`legal.${page}`)}</h1>
        {l === undefined ? <p>{t('common.loading')}</p> : !l ? <p>{t('legal.soon')}</p> : page === 'legal' ? (
          <>
            <h2>{t('legal.publisher')}</h2>
            <dl>{LEGAL_FIELDS.filter((k) => l[k]).map((k) => <div key={k}><dt>{t(`legal.${k}`)}</dt><dd><bdi>{l[k]}</bdi></dd></div>)}</dl>
            <h2>{t('legal.hosting')}</h2>
            <p>{t('legal.hostingText')}</p>
          </>
        ) : PRIVACY.map((k) => (
          <section key={k}><h2>{t(`priv.${k}`)}</h2><p>{t(`priv.${k}Text`, { name: l.name, address: l.address, email: l.email })}</p>{k === 'who' && l.cndp && <p>{t('legal.cndp')} : <bdi>{l.cndp}</bdi></p>}</section>
        ))}
        {l && <p className="lp-other"><a href={page === 'legal' ? '/confidentialite' : '/mentions-legales'}>{t(page === 'legal' ? 'legal.privacy' : 'legal.legal')}</a></p>}
      </main>
    </div>
  )
}
