// Edge Function « update-member » : le propriétaire change l'email de connexion d'un membre de son équipe.
// Le mot de passe du membre ne change pas. S'il ne s'est jamais connecté, renvoie un nouveau lien d'activation.
// Corps : { user_id, email }
import { admin, caller, cors, env, json } from '../_shared/http.ts'
import { sendEmail } from '../_shared/messaging.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { user } = await caller(req)
    if (!user) return json({ error: 'not_signed_in' }, 401)
    const db = admin()
    const { data: me } = await db.from('profiles').select('company_id, role, active').eq('id', user.id).single()
    if (!me || me.role !== 'owner' || !me.active) return json({ error: 'owner_only' }, 403)

    const { user_id, email } = await req.json()
    const mail = String(email ?? '').trim().toLowerCase()
    if (!user_id || mail.length > 80 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return json({ error: 'invalid_input' }, 400)
    // Son propre email se change avec confirmation par email, depuis l'interface.
    if (user_id === user.id) return json({ error: 'member_own_email' }, 400)

    const { data: m } = await db.from('profiles').select('id, full_name').eq('id', user_id).eq('company_id', me.company_id).maybeSingle()
    if (!m) return json({ error: 'member_not_found' }, 404)
    // Un administrateur de la plateforme ne dépend pas d'une société : son identifiant est protégé.
    const { data: pa, error: paErr } = await db.from('platform_admins').select('user_id').eq('user_id', user_id).maybeSingle()
    if (paErr) return json({ error: 'update_failed' }, 500)
    if (pa) return json({ error: 'member_protected' }, 403)

    const { data: before } = await db.auth.admin.getUserById(user_id)
    if (!before?.user) return json({ error: 'member_not_found' }, 404)
    const old = before.user.email ?? ''
    if (old === mail) return json({ ok: true, link: null })

    const { error } = await db.auth.admin.updateUserById(user_id, { email: mail, email_confirm: true })
    if (error) {
      const exists = /already|registered|exists/i.test(error.message)
      return json({ error: exists ? 'email_exists' : 'update_failed' }, exists ? 409 : 400)
    }
    // Déjà fait par le déclencheur de la base (0018) ; sans effet si c'est à jour.
    await db.from('profiles').update({ email: mail }).eq('id', user_id)
    await db.from('audit_log').insert({ actor: user.id, actor_kind: 'system', action: 'update_member_email', target: user_id, details: { from: old, to: mail } }).then(() => {}, () => {})

    // Jamais connecté : l'ancien lien est parti à la mauvaise adresse, on en donne un nouveau.
    let link: string | null = null
    if (!before.user.last_sign_in_at) {
      const { data } = await db.auth.admin.generateLink({ type: 'recovery', email: mail, options: { redirectTo: env('APP_URL', 'https://tufu.pages.dev') } })
      link = data?.properties?.action_link ?? null
    } else if (env('RESEND_API_KEY') && old) {
      // L'intéressé est prévenu à son ancienne adresse.
      await sendEmail(old, 'Votre email de connexion TUFU a changé',
        `Bonjour ${m.full_name},\n\nLe propriétaire de votre société a changé votre email de connexion TUFU : ${mail}.\nVotre mot de passe reste le même.\n\nSi ce changement vous surprend, contactez-le.`).catch(() => {})
    }
    return json({ ok: true, link })
  } catch (_e) {
    return json({ error: 'update_failed' }, 500)
  }
})
