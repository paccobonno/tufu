-- 0021 : contrôles de sécurité réels (portail), fonctions fermées aux visiteurs, identité légale, offre Entreprise sans « Accès API ».

-- « Accès API » était vendu avec l'offre Entreprise mais n'existe pas encore.
update plans set features = array_remove(features, 'api') where 'api' = any(features);

-- ---------- Fonctions fermées aux visiteurs ----------
alter function guard_driver_mission_update() set search_path = public;
alter function missions_quantity_text() set search_path = public;
do $$ declare f record; begin
  -- Fonctions de déclencheur : jamais appelées directement
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef and p.prorettype = 'trigger'::regtype loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
  -- Fonctions de l'application : compte obligatoire (chacune vérifie en plus le rôle)
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('accept_deal','admin_tenant_detail','admin_tenants','admin_update_tenant','decide_deletion',
             'my_payment_account','next_invoice_number','platform_metrics','report_error') loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
  -- Réservées au serveur
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = 'online_payments_allowed' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- ---------- Contrôles réels ----------
-- Chaque ligne : { key, state: ok | warn | bad | unknown, n }
create or replace function admin_security_checks() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb := '[]'; n integer; m integer; jobs constant integer := 6;
begin
  if not is_platform_admin() then raise exception 'platform admin only'; end if;

  select count(*) into n from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  r := r || jsonb_build_object('key', 'rls', 'state', case when n = 0 then 'ok' else 'bad' end, 'n', n);

  begin
    execute $q$ select count(*) from platform_admins a where not exists (select 1 from auth.mfa_factors f where f.user_id = a.user_id and f.status = 'verified') $q$ into n;
    r := r || jsonb_build_object('key', 'mfa', 'state', case when n = 0 then 'ok' else 'bad' end, 'n', n);
  exception when others then r := r || jsonb_build_object('key', 'mfa', 'state', 'unknown', 'n', 0); end;

  begin
    execute $q$ select count(*) from cron.job where jobname like 'tufu-%' and active $q$ into n;
    execute $q$ select count(*) from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname like 'tufu-%' and d.status = 'failed' and d.start_time > now() - interval '1 day' $q$ into m;
    r := r || jsonb_build_object('key', case when n < jobs then 'cron_missing' else 'cron' end,
      'state', case when n < jobs then 'bad' when m > 0 then 'warn' else 'ok' end, 'n', case when n < jobs then jobs - n else m end);
  exception when others then r := r || jsonb_build_object('key', 'cron', 'state', 'unknown', 'n', 0); end;

  select count(*) into n from message_log where status = 'failed' and created_at > now() - interval '7 days';
  r := r || jsonb_build_object('key', 'messages', 'state', case when n = 0 then 'ok' else 'warn' end, 'n', n);
  select count(*) into n from outbox where status = 'pending' and run_at < now() - interval '1 hour';
  r := r || jsonb_build_object('key', 'queue', 'state', case when n = 0 then 'ok' else 'warn' end, 'n', n);
  select count(*) into n from client_errors where created_at > now() - interval '7 days';
  r := r || jsonb_build_object('key', 'errors', 'state', case when n = 0 then 'ok' else 'warn' end, 'n', n);
  return r;
end $$;
revoke all on function admin_security_checks() from public, anon;
grant execute on function admin_security_checks() to authenticated;

-- ---------- Mentions légales ----------
-- Identité de l'éditeur, saisie dans le portail. Les pages publiques ne s'affichent que si l'essentiel est renseigné.
alter table platform_settings add column if not exists legal jsonb not null default '{}';
create or replace function public_legal() returns jsonb
language sql stable security definer set search_path = public as $$
  select legal from platform_settings
  where coalesce(btrim(legal->>'name'), '') <> '' and coalesce(btrim(legal->>'address'), '') <> '' and coalesce(btrim(legal->>'email'), '') <> ''
$$;
revoke all on function public_legal() from public;
grant execute on function public_legal() to anon, authenticated;
