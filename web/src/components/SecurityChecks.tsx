import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import Icon from './Icon'

type State = 'ok' | 'warn' | 'bad' | 'unknown'
interface Check { key: string; state: State; n: number }
const ICON: Record<State, string> = { ok: 'check', warn: 'bell', bad: 'ban', unknown: 'clock' }
const ORDER: State[] = ['bad', 'warn', 'unknown', 'ok']

/** Contrôles faits à l'ouverture de la page : base (admin_security_checks), en-têtes du site et fonctions serveur. Jamais de coche fixe. */
export default function SecurityChecks() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Check[] | null>(null)
  const run = async () => {
    setRows(null)
    const [db, headers, fn] = await Promise.all([
      supabase.rpc('admin_security_checks').then(({ data, error }): Check[] => (error || !data ? [{ key: 'db', state: 'unknown', n: 0 }] : (data as Check[]))),
      fetch('/', { method: 'HEAD', cache: 'no-store' }).then((r): Check => {
        const missing = ['content-security-policy', 'strict-transport-security', 'x-frame-options'].filter((h) => !r.headers.get(h)).length
        return { key: 'headers', state: missing ? 'bad' : 'ok', n: missing }
      }).catch((): Check => ({ key: 'headers', state: 'unknown', n: 0 })),
      supabase.functions.invoke('gateway-status', { method: 'GET' }).then(({ data, error }): Check[] => (error || !data?.status
        ? [{ key: 'functions', state: 'bad', n: 0 }]
        : [{ key: 'functions', state: 'ok', n: 0 }, { key: 'email', state: data.status.messaging.email ? 'ok' : 'bad', n: 0 }])),
    ])
    // Les sauvegardes ne se lisent pas depuis l'application : à vérifier dans Supabase
    setRows([...db, headers, ...fn, { key: 'backups', state: 'warn' as State, n: 0 }].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)))
  }
  useEffect(() => { run() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="card">
      <h2 className="hrow">{t('rel.checks')}<button className="btn ghost sm" onClick={run} disabled={!rows}>{t('sec.again')}</button></h2>
      {!rows ? <p className="note">{t('common.loading')}</p> : (
        <ul className="chk">{rows.map((r) => (
          <li key={r.key}><span className={r.state}><Icon name={ICON[r.state]} size={14} /></span>
            <div><b>{t(`sec.${r.key}`)}</b><br /><small className="note">{r.state === 'unknown' ? t('sec.unknown') : t(`sec.${r.key}_${r.state}`, { n: r.n })}</small></div></li>
        ))}</ul>
      )}
    </div>
  )
}
