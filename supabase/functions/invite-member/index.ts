// Edge Function « invite-member » : le propriétaire donne un accès à un membre de l'équipe
// (opérateur, chauffeur pour l'app mobile, ou autre propriétaire).
// Renvoie un lien d'activation à transmettre (WhatsApp, SMS…) : il fonctionne même sans service d'email.
// Si Resend est configuré (RESEND_API_KEY), le lien est aussi envoyé par email.
// Corps : { email, full_name, role: 'owner'|'operator'|'driver', driver_id?: uuid (chauffeur déjà créé) }
import { admin, caller, cors, env, json } from '../_shared/http.ts'
import { sendEmail } from '../_shared/messaging.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { user } = await caller(req)
    if (!user) return json({ error: 'not_signed_in' }, 401)
    const db = admin()
    const { data: me } = await db.from('profiles').select('company_id, role, active, full_name').eq('id', user.id).single()
    if (!me || me.role !== 'owner' || !me.active) return json({ error: 'owner_only' }, 403)

    const { email, full_name, role, driver_id } = await req.json()
    const mail = String(email ?? '').trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail) || !full_name || !['owner', 'operator', 'driver'].includes(role)) return json({ error: 'invalid_input' }, 400)

    // Chauffeur existant : il doit appartenir à la même société et ne pas avoir déjà un compte
    if (driver_id) {
      const { data: d } = await db.from('drivers').select('id, user_id').eq('id', driver_id).eq('company_id', me.company_id).maybeSingle()
      if (!d) return json({ error: 'driver_not_found' }, 404)
      if (d.user_id) return json({ error: 'driver_has_account' }, 409)
    }

    // Limite d'utilisateurs de l'offre : vérifiée avant de créer le compte
    const { count } = await db.from('profiles').select('id', { count: 'exact', head: true }).eq('company_id', me.company_id).eq('active', true)
    const { data: co } = await db.from('companies').select('status, plans(user_limit)').eq('id', me.company_id).single()
    const limit = (co?.plans as unknown as { user_limit: number | null } | null)?.user_limit
    if (co?.status !== 'trial' && limit != null && (count ?? 0) >= limit) return json({ error: 'plan_user_limit' }, 409)

    const redirectTo = env('APP_URL', 'https://tufu.pages.dev')
    const { data: link, error } = await db.auth.admin.generateLink({
      type: 'invite', email: mail,
      options: { redirectTo, data: { full_name, company_id: me.company_id, role } },
    })
    if (error || !link?.user) {
      const exists = /already|registered|exists/i.test(error?.message ?? '')
      return json({ error: exists ? 'email_exists' : (error?.message ?? 'invite_failed') }, exists ? 409 : 400)
    }
    const uid = link.user.id
    const { error: pErr } = await db.from('profiles').upsert({ id: uid, company_id: me.company_id, full_name, email: mail, role, active: true })
    if (pErr) return json({ error: pErr.message }, 400)
    if (role === 'driver') {
      if (driver_id) await db.from('drivers').update({ user_id: uid }).eq('id', driver_id).eq('company_id', me.company_id)
      else await db.from('drivers').insert({ company_id: me.company_id, user_id: uid, full_name })
    }

    const actionLink = link.properties.action_link
    let emailed = false
    if (env('RESEND_API_KEY')) {
      const r = await sendEmail(mail, 'Votre accès TUFU',
        `Bonjour ${full_name},\n\n${me.full_name} vous a ouvert un accès à TUFU.\nCliquez sur ce lien pour choisir votre mot de passe :\n${actionLink}\n\nCe lien est personnel et expire rapidement.`)
      emailed = r.ok
    }
    await db.from('audit_log').insert({ actor: user.id, actor_kind: 'system', action: 'invite_member', target: uid, details: { role, email: mail } }).then(() => {}, () => {})
    return json({ ok: true, user_id: uid, link: actionLink, emailed })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})
