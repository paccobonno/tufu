import { useTranslation } from 'react-i18next'

/** Bandeau de la démonstration publique : rappelle que tout est fictif, change de rôle, mène à l'inscription. */
export default function DemoBar({ role }: { role: string }) {
  const { t } = useTranslation()
  const pick = (r: string) => { localStorage.setItem('demo-role', r); location.hash = '#/'; location.reload() }
  return (
    <div className="dbar">
      <b>{t('demo.title')}</b><span>{t('demo.text')}</span>
      <div>
        <select className="psel sm" aria-label={t('demo.role')} value={role} onChange={(e) => pick(e.target.value)}>
          {['owner', 'operator'].map((r) => <option key={r} value={r}>{t('demo.as', { role: t(`role.${r}`) })}</option>)}
        </select>
        <a className="btn em sm" href="/login?signup=1">{t('lp.start')}</a>
        <a className="lnk" href="/accueil">{t('demo.quit')}</a>
      </div>
    </div>
  )
}
