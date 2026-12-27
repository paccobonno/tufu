// Edge Function « delete-member » : le propriétaire supprime un membre de son équipe, après avoir ressaisi SON mot de passe.
// Le compte est supprimé pour de bon ; missions, documents, demandes et fiche chauffeur restent dans la société.
// Corps : { user_id, password }
import { createClient } from 'npm:@supabase/supabase-js@2'
import { admin, caller, cors, json } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { user } = await caller(req)
    if (!user?.email) return json({ error: 'not_signed_in' }, 401)
    const db = admin()
    const { data: me } = await db.from('profiles').select('company_id, role, active').eq('id', user.id).single()
    if (!me || me.role !== 'owner' || !me.active) return json({ error: 'owner_only' }, 403)

    const { user_id, password } = await req.json()
    if (typeof user_id !== 'string' || typeof password !== 'string' || !password || password.length > 200) return json({ error: 'invalid_input' }, 400)
    if (user_id === user.id) return json({ error: 'member_self' }, 400)

    // Mot de passe vérifié sur une connexion à part, refermée aussitôt (les sessions du propriétaire ne bougent pas).
    const check = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })
    const { error: bad } = await check.auth.signInWithPassword({ email: user.email, password })
    if (bad) return bad.status === 429 ? json({ error: 'rate_limited' }, 429) : bad.status === 400 ? json({ error: 'wrong_password' }, 403) : json({ error: 'delete_failed' }, 500)
    await check.auth.signOut({ scope: 'local' }).catch(() => {})

    const { data: m } = await db.from('profiles').select('id, full_name, email, role').eq('id', user_id).eq('company_id', me.company_id).maybeSingle()
    if (!m) return json({ error: 'member_not_found' }, 404)
    const { data: pa, error: paErr } = await db.from('platform_admins').select('user_id').eq('user_id', user_id).maybeSingle()
    if (paErr) return json({ error: 'delete_failed' }, 500)
    if (pa) return json({ error: 'member_protected' }, 403)

    await db.rpc('release_member_files', { uid: user_id })
    const { error } = await db.auth.admin.deleteUser(user_id)
    if (error) { console.error('delete-member', error.message); return json({ error: 'delete_failed' }, 500) }
    await db.from('audit_log').insert({ actor: user.id, actor_kind: 'system', action: 'delete_member', target: user_id, details: { name: m.full_name, role: m.role, company_id: me.company_id } }).then(() => {}, () => {})
    return json({ ok: true })
  } catch (_e) {
    return json({ error: 'delete_failed' }, 500)
  }
})
