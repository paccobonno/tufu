-- 0024 : ce que l'app chauffeur affiche autour d'une mission.
-- La table des clients et les paramètres restent fermés au chauffeur : seuls le nom du client de SES missions,
-- le nom de sa société et le téléphone du bureau lui sont donnés (ni prix, ni email, ni contact du client).
create or replace function driver_context() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when my_role() = 'driver' then jsonb_build_object(
    'company', (select coalesce(nullif(btrim(s.legal_name), ''), c.name) from companies c left join company_settings s on s.company_id = c.id where c.id = my_company()),
    'phone', (select nullif(btrim(phone), '') from company_settings where company_id = my_company()),
    'clients', (select coalesce(jsonb_object_agg(m.id, k.name), '{}') from (
        select id, client_id from missions where driver_id = my_driver_id() order by planned_at desc limit 200) m join clients k on k.id = m.client_id)) end
$$;
revoke all on function driver_context() from public, anon;
grant execute on function driver_context() to authenticated;
