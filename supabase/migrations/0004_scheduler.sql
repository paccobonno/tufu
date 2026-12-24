-- TUFU — tâches planifiées (pg_cron + pg_net).
-- L'adresse du projet et le secret des tâches sont lus dans le coffre-fort Supabase (Vault),
-- jamais écrits dans le code. Pour les enregistrer une fois :
--   select tufu_setup_scheduler('https://<projet>.supabase.co', '<CRON_SECRET>');
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function tufu_call(path text) returns bigint
language plpgsql security definer set search_path = public, vault as $$
declare v_url text; v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'tufu_project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'tufu_cron_secret';
  if v_url is null or v_secret is null then raise exception 'tufu_setup_scheduler() n''a pas encore été exécutée'; end if;
  return net.http_post(
    url := v_url || '/functions/v1/' || path,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
end $$;
revoke all on function tufu_call(text) from public, anon, authenticated;

create or replace function tufu_setup_scheduler(project_url text, cron_secret text) returns text
language plpgsql security definer set search_path = public, vault, cron as $$
begin
  delete from vault.secrets where name in ('tufu_project_url', 'tufu_cron_secret');
  perform vault.create_secret(rtrim(project_url, '/'), 'tufu_project_url');
  perform vault.create_secret(cron_secret, 'tufu_cron_secret');
  -- Heures en UTC (Maroc : UTC+1 hors ramadan)
  perform cron.schedule('tufu-automations', '*/5 * * * *', $c$ select tufu_call('automations-run') $c$);
  perform cron.schedule('tufu-daily-reminders', '0 7 * * *', $c$ select tufu_call('automations-run?daily=1') $c$);
  perform cron.schedule('tufu-billing', '30 6 * * *', $c$ select tufu_call('billing-run') $c$);
  perform cron.schedule('tufu-purge-positions', '0 3 * * *', $c$ delete from position_history where recorded_at < now() - interval '180 days' $c$);
  return 'Tâches planifiées : automatisations (5 min), relances (7h UTC), facturation (6h30 UTC), purge GPS (3h UTC)';
end $$;
revoke all on function tufu_setup_scheduler(text, text) from public, anon, authenticated;
