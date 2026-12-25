import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BANK_FIELDS, type Bank } from '../lib/bills'

/** Coordonnées bancaires de TUFU, copiables d'un clic. */
export default function BankDetails({ bank, reference }: { bank: Bank | null; reference?: string }) {
  const { t } = useTranslation()
  const [done, setDone] = useState('')
  if (!bank) return <p className="note">{t('bill.noBank')}</p>
  const copy = async (k: string, v: string) => { try { await navigator.clipboard.writeText(v); setDone(k); setTimeout(() => setDone(''), 2000) } catch { /* presse-papiers refusé */ } }
  const rows: [string, string][] = [...BANK_FIELDS.filter((k) => bank[k]).map((k) => [k, bank[k]!] as [string, string]), ...(reference ? [['reference', reference] as [string, string]] : [])]
  return (
    <dl className="bankd">
      {rows.map(([k, v]) => <div key={k}><dt>{t(k === 'reference' ? 'bill.reference' : `bill.bank.${k}`)}</dt><dd><bdi dir="ltr">{v}</bdi>{!['holder', 'bank'].includes(k) && <button type="button" className="lnk" onClick={() => copy(k, v)}>{t(done === k ? 'bill.copied' : 'bill.copy')}</button>}</dd></div>)}
    </dl>
  )
}
