// Agent Claude du portail TUFU.
// POST { messages: [{role, content}], lang }      → réponse de l'agent + actions proposées
// POST { confirm: "<id proposition>" }             → exécute une action proposée (après clic de l'administrateur)
// POST { cancel: "<id proposition>" }              → annule
// L'agent LIT librement les données de la plateforme, mais toute MODIFICATION passe par une proposition
// que l'administrateur confirme. Chaque exécution est inscrite au journal d'audit (actor_kind = 'agent').
import { admin, caller, cors, env, json } from '../_shared/http.ts'

const MODEL = env('ANTHROPIC_MODEL', 'claude-sonnet-5-5')
const LANG: Record<string, string> = { fr: 'français', ar: 'arabe', en: 'anglais', es: 'espagnol' }

const TOOLS = [
  { name: 'get_overview', description: 'Indicateurs de la plateforme : sociétés par statut, revenu mensuel récurrent par devise, véhicules, paiements échoués, tickets ouverts, volume et commission de la bourse.', input_schema: { type: 'object', properties: {} } },
  { name: 'list_tenants', description: 'Sociétés clientes (id, nom, pays, devise, passerelle, offre, statut, fin d’essai, véhicules, utilisateurs).', input_schema: { type: 'object', properties: { status: { type: 'string', enum: ['trial', 'active', 'past_due', 'suspended'] } } } },
  { name: 'list_payments', description: 'Derniers paiements (abonnements et factures), filtrables par statut.', input_schema: { type: 'object', properties: { status: { type: 'string', enum: ['pending', 'paid', 'failed', 'refunded'] } } } },
  { name: 'list_tickets', description: 'Tickets de support non fermés avec leurs derniers messages.', input_schema: { type: 'object', properties: {} } },
  { name: 'propose_tenant_update', description: 'Propose de modifier une société : statut, offre, passerelle ou prolongation d’essai. Exécuté seulement après confirmation.', input_schema: { type: 'object', properties: { tenant_id: { type: 'string' }, status: { type: 'string', enum: ['trial', 'active', 'past_due', 'suspended'] }, plan_id: { type: 'string', enum: ['small', 'starter', 'pro', 'enterprise'] }, gateway: { type: 'string', enum: ['cmi', 'stripe'] }, extend_trial_days: { type: 'integer', minimum: 1, maximum: 90 }, reason: { type: 'string' } }, required: ['tenant_id', 'reason'] } },
  { name: 'propose_ticket_reply', description: 'Propose une réponse à un ticket (et éventuellement sa fermeture).', input_schema: { type: 'object', properties: { ticket_id: { type: 'string' }, body: { type: 'string' }, close: { type: 'boolean' } }, required: ['ticket_id', 'body'] } },
  { name: 'propose_announcement', description: 'Propose une annonce envoyée aux sociétés clientes.', input_schema: { type: 'object', properties: { title: { type: 'string' }, body: { type: 'string' }, audience: { type: 'string', enum: ['all', 'MA', 'intl'] } }, required: ['title', 'body'] } },
  { name: 'propose_dev_task', description: 'Propose une tâche de développement pour l’agent Claude Code : une issue GitHub mentionnant @claude, qui code la modification et ouvre une pull request à relire.', input_schema: { type: 'object', properties: { title: { type: 'string' }, details: { type: 'string', description: 'Ce qu’il faut changer, pourquoi, critères d’acceptation' } }, required: ['title', 'details'] } },
]

type DB = ReturnType<typeof admin>

async function readTool(db: DB, name: string, input: Record<string, string>) {
  switch (name) {
    case 'get_overview': {
      const { data: c } = await db.from('companies').select('status, currency, plan_id')
      const { data: plans } = await db.from('plans').select('*')
      const mrr: Record<string, number> = {}
      for (const x of c ?? []) if (['active', 'past_due'].includes(x.status)) {
        const p = plans?.find((y) => y.id === x.plan_id)
        if (p) mrr[x.currency] = (mrr[x.currency] ?? 0) + Number(x.currency === 'MAD' ? p.price_mad : x.currency === 'EUR' ? p.price_eur : p.price_usd)
      }
      const count = (s: string) => (c ?? []).filter((x) => x.status === s).length
      const { count: vehicles } = await db.from('vehicles').select('*', { count: 'exact', head: true })
      const { count: failed } = await db.from('payments').select('*', { count: 'exact', head: true }).eq('status', 'failed')
      const { count: tickets } = await db.from('support_tickets').select('*', { count: 'exact', head: true }).neq('status', 'closed')
      const { data: deals } = await db.from('freight_deals').select('price').eq('status', 'accepted')
      const { data: fees } = await db.from('platform_fees').select('amount').is('waived_at', null)
      return { tenants: c?.length ?? 0, trial: count('trial'), active: count('active'), past_due: count('past_due'), suspended: count('suspended'), mrr, vehicles, failed_payments: failed, open_tickets: tickets, marketplace_gmv: (deals ?? []).reduce((s, d) => s + Number(d.price), 0), marketplace_commission: (fees ?? []).reduce((s, d) => s + Number(d.amount), 0) }
    }
    case 'list_tenants': {
      let q = db.from('companies').select('id, name, country, currency, gateway, plan_id, status, trial_ends_at').order('created_at', { ascending: false }).limit(100)
      if (input.status) q = q.eq('status', input.status)
      const { data } = await q
      return data
    }
    case 'list_payments': {
      let q = db.from('payments').select('id, company_id, purpose, provider, amount, currency, status, created_at').order('created_at', { ascending: false }).limit(50)
      if (input.status) q = q.eq('status', input.status)
      const { data } = await q
      return data
    }
    case 'list_tickets': {
      const { data } = await db.from('support_tickets').select('id, company_id, subject, priority, status, created_at, ticket_messages(body, is_staff, created_at)').neq('status', 'closed').limit(30)
      return data
    }
  }
  return { error: 'unknown tool' }
}

async function execute(db: DB, adminId: string, action: string, p: Record<string, unknown>) {
  const audit = (what: string, target: string | null, details: unknown) =>
    db.from('audit_log').insert({ actor: adminId, actor_kind: 'agent', action: what, target, details })
  if (action === 'propose_tenant_update') {
    const { data: c } = await db.from('companies').select('trial_ends_at').eq('id', p.tenant_id).single()
    const patch: Record<string, unknown> = {}
    for (const k of ['status', 'plan_id', 'gateway']) if (p[k]) patch[k] = p[k]
    if (p.extend_trial_days) {
      const base = new Date(Math.max(Date.now(), c?.trial_ends_at ? Date.parse(c.trial_ends_at) : 0))
      base.setDate(base.getDate() + Number(p.extend_trial_days)); patch.trial_ends_at = base.toISOString().slice(0, 10)
    }
    await db.from('companies').update(patch).eq('id', p.tenant_id)
    await audit('update_tenant', String(p.tenant_id), { ...patch, reason: p.reason })
    return 'ok'
  }
  if (action === 'propose_ticket_reply') {
    await db.from('ticket_messages').insert({ ticket_id: p.ticket_id, author: adminId, is_staff: true, body: p.body })
    await db.from('support_tickets').update({ status: p.close ? 'closed' : 'pending' }).eq('id', p.ticket_id)
    await audit('ticket_reply', String(p.ticket_id), { close: !!p.close })
    return 'ok'
  }
  if (action === 'propose_announcement') {
    await db.from('announcements').insert({ title: p.title, body: p.body, audience: p.audience ?? 'all' })
    await audit('announcement', null, { title: p.title })
    return 'ok'
  }
  if (action === 'propose_dev_task') {
    // Issue GitHub qui mentionne @claude : le workflow .github/workflows/claude.yml la prend en charge
    let url: string | null = null
    const repo = env('GITHUB_REPO'), token = env('GITHUB_TOKEN')
    if (repo && token) {
      const r = await fetch(`https://api.github.com/repos/${repo}/issues`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: p.title, body: `@claude ${p.details}\n\n_Créée depuis le portail TUFU._`, labels: ['claude'] }),
      })
      if (r.ok) url = (await r.json()).html_url
    }
    await db.from('dev_tasks').insert({ title: p.title, details: p.details, github_issue_url: url, status: url ? 'queued' : 'failed', created_by: adminId })
    await audit('dev_task', url, { title: p.title })
    return url ?? 'github not configured'
  }
  return 'unknown action'
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { client, user } = await caller(req)
    if (!user) return json({ error: 'not signed in' }, 401)
    const { data: isAdmin } = await client.rpc('is_platform_admin')
    if (!isAdmin) return json({ error: 'platform admin only' }, 403)
    const db = admin()
    const body = await req.json()

    if (body.confirm || body.cancel) {
      const id = body.confirm ?? body.cancel
      const { data: prop } = await db.from('agent_proposals').select('*').eq('id', id).eq('status', 'pending').maybeSingle()
      if (!prop) return json({ error: 'proposal not found' }, 404)
      if (body.cancel) { await db.from('agent_proposals').update({ status: 'cancelled' }).eq('id', id); return json({ ok: true }) }
      const result = await execute(db, user.id, prop.action, prop.payload)
      await db.from('agent_proposals').update({ status: 'confirmed' }).eq('id', id)
      return json({ ok: true, result })
    }

    const system = `Tu es l'agent d'administration de TUFU, un SaaS de gestion transport (Maroc et international). Tu assistes l'administrateur de la plateforme. Réponds en ${LANG[body.lang] ?? 'français'}, brièvement et concrètement. Lis les données avec les outils avant de répondre ; n'invente jamais de chiffres. Pour toute modification, utilise un outil propose_* : l'administrateur confirmera dans l'interface, dis-le-lui clairement.`
    const messages: unknown[] = (body.messages ?? []).slice(-20).map((m: { role: string; content: string }) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 4000) }))
    const proposals: { id: string; summary: string }[] = []

    for (let turn = 0; turn < 6; turn++) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: MODEL, max_tokens: 1500, system, tools: TOOLS, messages }),
      })
      if (!r.ok) return json({ error: `Claude API ${r.status}: ${await r.text()}` }, 502)
      const res = await r.json()
      messages.push({ role: 'assistant', content: res.content })
      if (res.stop_reason !== 'tool_use') {
        const text = (res.content as { type: string; text?: string }[]).filter((c) => c.type === 'text').map((c) => c.text).join('\n')
        return json({ text, proposals })
      }
      const results = []
      for (const c of res.content as { type: string; id: string; name: string; input: Record<string, unknown> }[]) {
        if (c.type !== 'tool_use') continue
        let out: unknown
        if (c.name.startsWith('propose_')) {
          const summary = `${c.name.replace('propose_', '')} · ${JSON.stringify(c.input).slice(0, 200)}`
          const { data: prop } = await db.from('agent_proposals').insert({ action: c.name, payload: c.input, summary, created_by: user.id }).select('id').single()
          proposals.push({ id: prop!.id, summary })
          out = { status: 'awaiting_admin_confirmation', proposal_id: prop!.id }
        } else {
          out = await readTool(db, c.name, c.input as Record<string, string>)
        }
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out).slice(0, 20000) })
      }
      messages.push({ role: 'user', content: results })
    }
    return json({ text: '…', proposals })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})
