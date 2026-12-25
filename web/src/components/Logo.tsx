import { useTranslation } from 'react-i18next'

export function LogoMark() {
  return (
    <svg viewBox="88 48 634 666" aria-hidden="true" strokeWidth="16" strokeLinejoin="round">
      <path d="M160 200 215 140 295 118 312 180 225 262 165 235Z" fill="#35bfc6" stroke="#35bfc6" />
      <path d="M335 130 385 72 500 67 705 195 700 355 515 440 380 465 365 440 570 255 480 200 345 165Z" fill="#fba118" stroke="#fba118" />
      <path d="M105 385 190 320 290 285 420 285 245 425 240 510 280 530 325 515 390 570 390 660 345 640 240 630 150 580 105 520Z" fill="#fba118" stroke="#fba118" />
      <path d="M430 555 510 525 560 455 630 455 632 580 428 698Z" fill="#0a6cff" stroke="#0a6cff" />
    </svg>
  )
}
export default function Logo({ tagline = false }: { tagline?: boolean }) {
  const { t } = useTranslation()
  return <div className="logo"><LogoMark /><span className="lname">TUFU{tagline && <small>{t('dash.product')}</small>}</span></div>
}
