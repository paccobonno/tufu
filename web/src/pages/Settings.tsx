import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useSettings, type Settings as S } from '../lib/settings'
import { useProfile, type Profile, type Role } from '../lib/session'
import InviteDialog from '../components/InviteDialog'
import DeleteMember from '../components/DeleteMember'
import MemberDialog from '../components/MemberDialog'
import Chip from '../components/Chip'
import Icon from '../components/Icon'
import { usePaged } from '../lib/paged'
import PageHead from '../components/PageHead'
import PaymentAccount from '../components/PaymentAccount'
import { friendlyError, focusField } from '../lib/errors'
import { checkValue, clean, example, type Check } from '../lib/validate'
import PlaceInput from '../components/PlaceInput'
import CompanyLogo from '../components/CompanyLogo'
import StampCard from '../components/StampCard'

type Field = [keyof S, 'text' | 'number' | 'email' | 'select' | 'textarea' | 'bool' | 'days', string[]?, boolean?]
const SECTIONS: { id: string; icon: string; fields: Field[] }[] = [
  { id: 'company', icon: 'company', fields: [
    ['legal_name', 'text', undefined, true], ['legal_form', 'select', ['SARL', 'SARL AU', 'SA', 'SNC', 'Auto-entrepreneur']],
    ['activity', 'select', ['marchandise', 'personnel', 'touristique', 'mixte']], ['ice', 'text'], ['rc', 'text'],
    ['if_number', 'text'], ['patente', 'text'], ['address', 'text', undefined, true],
    ['city', 'text'], ['cnss', 'text'], ['phone', 'text', undefined, true], ['email', 'email', undefined, true],
  ] },
  { id: 'invoicing', icon: 'billing', fields: [
    ['vat_transport', 'number'], ['vat_other', 'number'], ['invoice_prefix', 'text'], ['invoice_next', 'number'],
    ['quote_prefix', 'text'], ['payment_terms_days', 'number'], ['late_fee_pct', 'number'], ['bank_name', 'text'],
    ['rib', 'text', undefined, true], ['invoice_footer', 'textarea', undefined, true],
  ] },
  { id: 'rates', icon: 'tag', fields: [
    ['rate_truck', 'number'], ['rate_van', 'number'], ['rate_minibus', 'number'], ['rate_bus', 'number'],
    ['min_price', 'number'], ['waiting_per_hour', 'number'], ['night_pct', 'number'], ['weekend_pct', 'number'],
  ] },
  { id: 'costs', icon: 'fuel', fields: [
    ['fuel_price', 'number'], ['overconsumption_pct', 'number'], ['adblue_price', 'number'], ['toll_per_100km', 'number'],
    ['driver_allowance_day', 'number'], ['maintenance_per_km', 'number'], ['tyres_per_km', 'number'],
  ] },
  { id: 'fleet', icon: 'bell', fields: [
    ['alert_days', 'number'], ['norm_truck', 'number'], ['norm_van', 'number'], ['norm_minibus', 'number'], ['norm_bus', 'number'],
  ] },
  { id: 'reminders', icon: 'clients', fields: [['reminder_before_days', 'number', undefined, true], ['reminder_on_due', 'bool'], ['reminder_after_days', 'days', undefined, true]] },
  { id: 'addons', icon: 'optim', fields: [['addon_market', 'bool'], ['addon_optim', 'bool'], ['addon_payments', 'bool']] },
]

/** Contrôle de chaque réglage (les nombres sont tous positifs, les pourcentages plafonnés à 100). */
const CHECKS: Partial<Record<keyof S, Check>> = { ice: 'ice', if_number: 'if', phone: 'phone', email: 'email', rib: 'rib', vat_transport: 'pct', vat_other: 'pct', late_fee_pct: 'pct', payment_terms_days: 'integer', invoice_next: 'integer', alert_days: 'integer' }

export default function Settings() {
  const { t } = useTranslation()
  const { settings, setSettings, reload } = useSettings()
  const [msg, setMsg] = useState('')

  const [errs, setErrs] = useState<Record<string, string>>({})
  const base = useRef<S | null>(null)   // valeurs enregistrées : une ancienne valeur non touchée ne bloque pas
  if (settings && !base.current) base.current = settings
  if (!settings) return <p className="note">{t('common.loading')}</p>

  const set = (k: keyof S, v: string, num: boolean) =>
    { setSettings({ ...settings, [k]: num ? (v === '' ? 0 : Number(v)) : v }); if (errs[k]) setErrs(({ [k]: _, ...rest }) => rest) }
  const problem = (k: keyof S, type: string) => (settings[k] === base.current?.[k] ? '' : checkValue(CHECKS[k], type, settings[k], t(`s.${String(k)}`)))
  const blur = (k: keyof S, type: string) => { const m = problem(k, type); if (m) setErrs((e) => ({ ...e, [k]: m })) }

  const save = (fields: Field[]) => async (e: FormEvent) => {
    e.preventDefault()
    const wrong = fields.map(([k, type]) => [String(k), problem(k, type)] as const).filter(([, m]) => m)
    if (wrong.length) { setErrs(Object.fromEntries(wrong)); focusField(e.currentTarget as HTMLElement, wrong[0][0]); return }
    const patch = Object.fromEntries(fields.filter(([k]) => k !== 'addon_payments' || settings.platform_card).map(([k]) => [k, clean(CHECKS[k], settings[k])]))
    const { error } = await supabase.from('company_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('company_id', settings.company_id)
    if (!error) base.current = { ...settings }
    setMsg(error ? friendlyError(error).message : t('settings.saved'))
    setTimeout(() => setMsg(''), 2500)
  }

  const jump = (id: string) => document.getElementById(`set-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <>
      <PageHead title={t('settings.title')} sub={t('settings.subtitle')} />
      <div className="spills">
        {[...SECTIONS.map((s) => [s.id, s.icon]), ['logo', 'company'], ['stamp', 'stamp'], ['team', 'subcontracting']].map(([id, icon]) => (
          <button key={id} onClick={() => jump(id)}><Icon name={icon} size={20} />{t(`settings.${id}`)}</button>
        ))}
      </div>
      <div className="sgrid">
        {SECTIONS.map((sec) => (
          <form key={sec.id} id={`set-${sec.id}`} className={`card scard sec-${sec.id}`} onSubmit={save(sec.fields)} noValidate>
            <h2 className="ttl"><i><Icon name={sec.icon} /></i>{t(`settings.${sec.id}`)}</h2>
            <div className="fg">
              {sec.fields.filter(([k]) => k !== 'addon_payments' || settings.platform_card).map(([k, type, opts, wide]) => {
                const v = settings[k] ?? ''
                const label = t(`s.${String(k)}`)
                if (type === 'select') return (
                  <label key={k} className={wide ? 'w' : ''}>{label}
                    <select value={String(v)} onChange={(e) => set(k, e.target.value, false)}>
                      {opts!.map((o) => <option key={o} value={o}>{k === 'activity' ? t(`act.${o}`) : o}</option>)}
                    </select>
                  </label>
                )
                if (type === 'bool') return (
                  <label key={k} className="w">{label}
                    <select value={v ? '1' : '0'} onChange={(e) => setSettings({ ...settings, [k]: e.target.value === '1' })}>
                      <option value="1">{t('crud.yes')}</option><option value="0">{t('crud.no')}</option>
                    </select>
                  </label>
                )
                if (type === 'days') return (
                  <label key={k} className="w">{label}
                    <input inputMode="numeric" pattern="[0-9 ,]*" defaultValue={((v as unknown as number[]) ?? []).join(', ')} onChange={(e) => setSettings({ ...settings, [k]: e.target.value.split(/[ ,]+/).map(Number).filter((n) => n > 0 && n < 366) })} />
                  </label>
                )
                if (type === 'textarea') return (
                  <label key={k} className="w">{label}<textarea maxLength={400} value={String(v)} onChange={(e) => set(k, e.target.value, false)} /></label>
                )
                if (k === 'city') return <label key={k} data-field={k}>{label}<PlaceInput citiesOnly value={String(v)} onChange={(x) => set(k, x, false)} /></label>
                return (
                  <label key={k} data-field={k} className={`${wide ? 'w' : ''}${errs[k] ? ' bad' : ''}`}>{label}
                    <input type={type} value={String(v)} placeholder={example(CHECKS[k])} aria-invalid={errs[k] ? true : undefined} onBlur={() => blur(k, type)} step={type === 'number' ? 'any' : undefined} min={type === 'number' ? 0 : undefined}
                      inputMode={type === 'number' ? 'decimal' : undefined} onChange={(e) => set(k, e.target.value, type === 'number')} />{errs[k] && <small className="ferr">{errs[k]}</small>}
                  </label>
                )
              })}
            </div>
            <div className="row"><button className="btn em">{t('common.save')}</button></div>
          </form>
        ))}
        <CompanyLogo settings={settings} onSaved={reload} />
        <StampCard settings={settings} onSaved={reload} />
        {settings.platform_card && settings.addon_payments && <PaymentAccount />}
        <Team />
      </div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </>
  )
}

function Team() {
  const { t } = useTranslation()
  const me = useProfile()
  const [members, setMembers] = useState<Profile[]>([])
  const [form, setForm] = useState({ full_name: '', email: '', role: 'operator' as Role })

  const load = async () => {
    const { data } = await supabase.from('profiles').select('*').order('full_name')
    setMembers((data ?? []) as Profile[])
  }
  useEffect(() => { load() }, [])

  const [editing, setEditing] = useState<Profile | null>(null)
  const [msg, setMsg] = useState('')
  const saved = (m: string) => {
    setMsg(m); setTimeout(() => setMsg(''), 6000); load()
    window.dispatchEvent(new Event('tufu-profile')) // nom affiché dans le menu
  }
  const [inviting, setInviting] = useState<Role | null>(null)
  const invite = (e: FormEvent) => { e.preventDefault(); setInviting(form.role) }
  const roles: Role[] = ['owner', 'operator', 'driver']
  const [removing, setRemoving] = useState<Profile | null>(null)
  const list = usePaged(members, (m) => [m.full_name, m.email, t(`role.${m.role}`)], '', { of: (m) => (m.active ? 'active' : 'inactive'), keys: ['active', 'inactive'], label: (k) => t(`team.${k}`) })

  return (
    <div id="set-team" className="card scard wide">
      <h2 className="ttl"><i><Icon name="subcontracting" /></i>{t('settings.team')}</h2>
      <div className="roles">
        {roles.map((r) => (
          <div key={r}><Icon name={r === 'driver' ? 'drivers' : r} /><span><b>{t(`role.${r}`)}</b>{t(`role.${r}Desc`)}</span></div>
        ))}
      </div>
      {list.tools}
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>{t('team.name')}</th><th>{t('s.email')}</th><th>{t('team.role')}</th><th>{t('f.status')}</th><th></th></tr></thead>
          <tbody>
            {list.view.map((m) => {
              const self = m.id === me.id
              return (
                <tr key={m.id}>
                  <td data-l={t('team.name')}><b>{m.full_name}</b>{self && ` (${t('team.you')})`}</td>
                  <td data-l={t('s.email')}>{m.email ?? '—'}</td>
                  <td data-l={t('team.role')}>{t(`role.${m.role}`)}</td>
                  <td data-l={t('f.status')}><Chip tone={m.active ? 'ok' : 'bad'}>{m.active ? t('team.active') : t('team.inactive')}</Chip></td>
                  <td><span className="acts"><button className="btn ghost sm" onClick={() => setEditing(m)}><Icon name="edit" size={16} />{t('crud.edit')}</button>{!self && <button className="ib del" onClick={() => setRemoving(m)} aria-label={`${t('team.delete')} : ${m.full_name}`} title={t('team.delete')}><Icon name="trash" size={18} /></button>}</span></td>
                </tr>
              )
            })}
            {!list.view.length && <tr><td colSpan={5}>{list.none}</td></tr>}
          </tbody>
        </table>
      </div>
      {list.pager}
      <form className="inv" onSubmit={invite}>
        <label>{t('team.name')}<input required maxLength={60} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
        <label>{t('team.role')}
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
            {roles.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
          </select>
        </label>
        <button className="btn em"><Icon name="plus" size={18} />{t('team.invite')}</button>
      </form>
      {removing && <DeleteMember member={removing} onClose={() => setRemoving(null)} onDone={() => saved(t('team.deleted'))} />}
      {editing && <MemberDialog member={editing} self={editing.id === me.id} onClose={() => setEditing(null)} onSaved={saved} />}
      {msg && <div className="toast" role="status">{msg}</div>}
      {inviting && <InviteDialog role={inviting} fullName={form.full_name} onClose={() => { setInviting(null); setForm({ full_name: '', email: '', role: 'operator' }) }} onDone={load} />}
    </div>
  )
}
