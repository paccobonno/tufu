import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import Icon from './Icon'

/** Titre de page ; l'icône est celle de la rubrique du menu. */
export default function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  const seg = useLocation().pathname.split('/')[1] || 'dashboard'
  return (
    <div className="ph">
      <div>{seg !== 'admin' && <span className="phi"><Icon name={seg} size={34} /></span>}<div><h1>{title}</h1>{sub && <p>{sub}</p>}</div></div>
      {children}
    </div>
  )
}
