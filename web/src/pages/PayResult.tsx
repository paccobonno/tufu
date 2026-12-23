import { useTranslation } from 'react-i18next'
import Logo from '../components/Logo'

/** Retour du client après la page de paiement. Le statut définitif vient du callback serveur. */
export default function PayResult() {
  const { t } = useTranslation()
  const ok = new URLSearchParams(location.search).get('ok') === '1'
  return (
    <div className="login"><div className="card" style={{ maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Logo />
      <h1>{ok ? t('pay.success') : t('pay.cancelled')}</h1>
      <a className="btn" href="/">{t('admin.backToApp')}</a>
    </div></div>
  )
}
