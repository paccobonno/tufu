import { dateTime } from '../../lib/i18n'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import Chip from '../../components/Chip'
import PageHead from '../../components/PageHead'

interface Err { message: string; app: string; release: string | null; user_id: string | null; created_at: string }
interface Inc { id: string; title: string; severity: string; status: string; started_at: string; resolved_at: string | null }

const CHECKS = [
  ['MFA', 'is_platform_admin() exige aal2'], ['RLS', '0001–0003 : toutes les tables'], ['Secrets', 'Clés uniquement dans supabase secrets'],
  ['Rate limit', 'hit_rate_limit() : lien de paiement, erreurs'], ['Headers', 'web/public/_headers, web/vercel.json (CSP, HSTS)'],
  ['Dependabot', '.github/dependabot.yml'], ['Audit', 'audit_log'], ['Backups', 'Supabase : sauvegardes quotidiennes + PITR (offre Pro)'],
]

export default function Reliability() {
  const { t } = useTranslation()
  const [errs, setErrs] = useState<Err[]>([])
  const [inc, setInc] = useState<Inc[]>([])
  const load = async () => {
    const since = new Date(Date.now() - 7 * 864e5).toISOString()
    setErrs(((await supabase.from('client_errors').select('message, app, release, user_id, created_at').gte('created_at', since).limit(1000)).data ?? []) as Err[])
    setInc(((await supabase.from('incidents').select('*').order('started_at', { ascending: false }).limit(20)).data ?? []) as Inc[])
  }
  useEffect(() => { load() }, [])
  // Regroupe les erreurs identiques
  const groups = Object.values(errs.reduce<Record<string, { message: string; app: string; release: string | null; n: number; users: Set<string> }>>((acc, e) => {
    const k = `${e.app}|${e.message}`
    acc[k] ??= { message: e.message, app: e.app, release: e.release, n: 0, users: new Set() }
    acc[k].n++; if (e.user_id) acc[k].users.add(e.user_id)
    return acc
  }, {})).sort((a, b) => b.n - a.n)
  const declare = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget, f = new FormData(form); await supabase.from('incidents').insert({ title: f.get('title'), severity: f.get('severity') }); form.reset(); load() }
  const resolve = async (id: string) => { await supabase.from('incidents').update({ status: 'resolved', resolved_at: new Date().toISOString() }).eq('id', id); load() }
  return (
    <>
      <PageHead title={t('admin.security')} />
      <div className="card scroll"><h2>{t('rel.errors')} (7 j)</h2>
        <table className="stack"><thead><tr><th>{t('support.message')}</th><th className="num">{t('rel.count')}</th><th className="num">{t('rel.users')}</th></tr></thead><tbody>
          {groups.map((g, i) => <tr key={i}><td dir="ltr"><code>{g.message}</code><br /><small className="note">{g.app} {g.release}</small></td><td className="num">{g.n}</td><td className="num">{g.users.size}</td></tr>)}
          {!groups.length && <tr><td colSpan={3}>{t('common.empty')}</td></tr>}
        </tbody></table>
      </div>
      <div className="g2" style={{ marginTop: 16 }}>
        <div className="card"><h2>{t('rel.incidents')}</h2>
          <table className="stack"><tbody>{inc.map((n) => <tr key={n.id}><td><b>{n.title}</b><br /><small className="note">{dateTime(n.started_at)}</small></td><td><Chip tone={n.severity === 'minor' ? 'warn' : 'bad'}>{n.severity}</Chip></td><td>{n.status === 'resolved' ? <Chip tone="delivered">✓</Chip> : <button className="btn ghost sm" onClick={() => resolve(n.id)}>{t('rel.resolve')}</button>}</td></tr>)}</tbody></table>
          <form className="inv" onSubmit={declare}><label>{t('rel.newIncident')}<input name="title" required maxLength={140} /></label><label>&nbsp;<select name="severity"><option>minor</option><option>major</option><option>critical</option></select></label><button className="btn em">+</button></form>
        </div>
        <div className="card"><h2>{t('rel.checks')}</h2><ul className="chk">{CHECKS.map(([k, v]) => <li key={k} className="ok"><span>✓</span><div><b>{k}</b><br /><small className="note">{v}</small></div></li>)}</ul></div>
      </div>
    </>
  )
}
