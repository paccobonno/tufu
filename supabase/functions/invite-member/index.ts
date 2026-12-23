// Edge Function « invite-member » : le propriétaire invite un membre de l'équipe.
// Déploiement : supabase functions deploy invite-member
// Le client web l'appelle avec supabase.functions.invoke('invite-member', { body: { email, full_name, role } }).
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    // Client au nom de l'appelant, pour vérifier qu'il est bien propriétaire
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await caller.auth.getUser()
    if (!user) return json({ error: 'not signed in' }, 401)

    const { data: me } = await admin.from('profiles').select('company_id, role, active').eq('id', user.id).single()
    if (!me || me.role !== 'owner' || !me.active) return json({ error: 'owner only' }, 403)

    const { email, full_name, role } = await req.json()
    if (!email || !full_name || !['owner', 'operator', 'driver'].includes(role)) return json({ error: 'invalid input' }, 400)

    const { data: invited, error } = await admin.auth.admin.inviteUserByEmail(String(email).trim(), {
      data: { full_name, company_id: me.company_id, role },
    })
    if (error) return json({ error: error.message }, 400)

    const uid = invited.user.id
    await admin.from('profiles').upsert({ id: uid, company_id: me.company_id, full_name, email, role, active: true })
    if (role === 'driver') {
      await admin.from('drivers').insert({ company_id: me.company_id, user_id: uid, full_name })
    }
    return json({ ok: true, user_id: uid })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})
