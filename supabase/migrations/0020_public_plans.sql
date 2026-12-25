-- 0020 : offres affichées sur la page d'accueil (prix en dirhams et limites seulement), lisibles sans compte.
create or replace function public_plans() returns table (id text, name text, price_mad numeric, vehicle_limit integer, user_limit integer, features text[])
language sql stable security definer set search_path = public as
$$ select id, name, price_mad, vehicle_limit, user_limit, features from plans where active order by sort $$;
revoke all on function public_plans() from public;
grant execute on function public_plans() to anon, authenticated;
