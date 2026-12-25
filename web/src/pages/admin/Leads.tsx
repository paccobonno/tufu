import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { EntityForm } from '../../lib/crud'
import type { FieldDef } from '../../lib/crud'
import i18n from '../../lib/i18n'
import Icon from '../../components/Icon'
import PageHead from '../../components/PageHead'

interface Lead { id: string; company_name: string; contact_name: string | null; email: string | null; phone: string | null; city: string | null; fleet_size: number | null; source: string; stage: string }
const STAGES = ['new', 'contacted', 'demo', 'won', 'lost']
const FIELDS: FieldDef[] = [
  { key: 'company_name', type: 'text', label: 'lead.company', required: true, wide: true },
  { key: 'contact_name', type: 'text', label: 'cl.contact' }, { key: 'email', type: 'text', label: 's.email' },
  { key: 'phone', type: 'text', label: 'f.phone' }, { key: 'city', type: 'text', label: 'cl.city' },
  { key: 'fleet_size', type: 'number', label: 'lead.fleet' },
  { key: 'source', type: 'select', label: 'lead.source', options: ['web', 'salon', 'referral', 'linkedin', 'phone'] },
  { key: 'stage', type: 'select', label: 'lead.stage', options: STAGES, optionLabel: (s) => i18n.t(`ls.${s}`) },
  { key: 'notes', type: 'textarea', label: 'cl.notes' },
]

export default function Leads() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Lead[]>([])
  const [form, setForm] = useState<Record<string, unknown> | null>(null)
  const load = async () => setRows(((await supabase.from('leads').select('*').order('created_at', { ascending: false })).data ?? []) as Lead[])
  useEffect(() => { load() }, [])
  const [del, setDel] = useState<Lead | null>(null)
  const remove = async () => { if (del) await supabase.from('leads').delete().eq('id', del.id); setDel(null); load() }
  const move = async (l: Lead, stage: string) => { await supabase.from('leads').update({ stage }).eq('id', l.id); load() }
  return (
    <>
      <PageHead title={t('admin.leads')}><button className="btn em" onClick={() => setForm({ stage: 'new', source: 'web' })}><Icon name="plus" size={18} /> {t('lead.new')}</button></PageHead>
      <div className="kanban">
        {STAGES.map((s) => (
          <div key={s} className="kcol"><h3>{t(`ls.${s}`)} <span className="note">{rows.filter((r) => r.stage === s).length}</span></h3>
            {rows.filter((r) => r.stage === s).map((l) => (
              <article key={l.id} className="card kc">
                <button className="lnk" style={{ textAlign: 'start' }} onClick={() => setForm(l as unknown as Record<string, unknown>)}><b>{l.company_name}</b></button>
                <small className="note">{l.city ?? ''} · {l.fleet_size ?? '?'} {t('admin.vehicles')} · {l.source}</small>
                {(l.contact_name || l.email || l.phone) && <small className="lct">{l.contact_name}{l.email && <a href={`mailto:${l.email}`} dir="ltr">{l.email}</a>}{l.phone && <a href={`tel:${l.phone}`} dir="ltr">{l.phone}</a>}</small>}
                <select value={l.stage} onChange={(e) => move(l, e.target.value)} aria-label={t('lead.stage')}>{STAGES.map((x) => <option key={x} value={x}>{t(`ls.${x}`)}</option>)}</select>
                <button className="ib del" aria-label={t('crud.delete')} title={t('crud.delete')} onClick={() => setDel(l)}><Icon name="trash" size={18} /></button>
              </article>
            ))}
          </div>
        ))}
      </div>
      {del && <div className="ov" onClick={(e) => e.target === e.currentTarget && setDel(null)}><div className="dlg sm"><h2>{t('crud.delete')}</h2><p>{t('crud.deleteConfirm', { label: del.company_name })}</p><div className="row"><button className="btn ghost" onClick={() => setDel(null)}>{t('common.cancel')}</button><button className="btn danger" onClick={remove}>{t('crud.delete')}</button></div></div></div>}
      {form && <EntityForm table="leads" fields={FIELDS} initial={form} title={form.id ? t('crud.edit') : t('lead.new')} onClose={() => setForm(null)} onSaved={load} />}
    </>
  )
}
