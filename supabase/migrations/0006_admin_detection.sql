-- TUFU — l'interface doit savoir qu'un compte est administrateur AVANT la double authentification,
-- pour l'envoyer vers l'écran TOTP. is_platform_admin() exige aal2 et renvoie donc faux à ce stade.
-- am_platform_admin() ne donne accès à aucune donnée : elle dit seulement « ce compte figure dans platform_admins ».
create or replace function am_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid())
$$;
revoke all on function am_platform_admin() from public, anon;
grant execute on function am_platform_admin() to authenticated;
