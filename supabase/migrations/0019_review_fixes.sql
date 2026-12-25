-- 0019 : corrections de la revue complète (suivi en direct, statut des véhicules, bourse, support, factures, essai)
-- et demandes de démonstration envoyées depuis la page d'accueil publique.

-- ---------- Suivi en direct ----------
-- Un camion change de chauffeur : le nouveau doit pouvoir remplacer la dernière position (elle portait l'ancien chauffeur).
-- Et la position ne peut viser qu'un véhicule de la société.
create or replace function my_vehicle(v uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from vehicles where id = v and company_id = my_company()) $$;
revoke all on function my_vehicle(uuid) from public, anon;
grant execute on function my_vehicle(uuid) to authenticated;

drop policy if exists "driver upsert" on vehicle_positions;
create policy "driver upsert" on vehicle_positions for insert
  with check (company_id = my_company() and driver_id = my_driver_id() and my_vehicle(vehicle_id));
drop policy if exists "driver update" on vehicle_positions;
create policy "driver update" on vehicle_positions for update
  using (company_id = my_company() and my_role() = 'driver')
  with check (company_id = my_company() and driver_id = my_driver_id() and my_vehicle(vehicle_id));
drop policy if exists "driver insert" on position_history;
create policy "driver insert" on position_history for insert
  with check (company_id = my_company() and my_role() = 'driver' and my_vehicle(vehicle_id));

-- ---------- Missions : ce que le chauffeur peut changer ----------
-- Seulement l'avancement et la signature ; une mission livrée ou annulée ne se rouvre pas depuis l'app.
create or replace function guard_driver_mission_update() returns trigger
language plpgsql as $$
declare allowed text[] := array['status','started_at','delivered_at','signature_path'];
begin
  if my_role() = 'driver' then
    if (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then
      raise exception 'drivers may only update mission progress';
    end if;
    if old.status in ('delivered','cancelled') and new.status is distinct from old.status then
      raise exception 'mission_closed';
    end if;
  end if;
  if new.status = 'en_route' and old.started_at is null then new.started_at := now(); end if;
  if new.status = 'delivered' and new.delivered_at is null then new.delivered_at := now(); end if;
  return new;
end $$;

-- ---------- Statut des véhicules ----------
-- Calculé sur toutes les missions du véhicule : créer une mission à venir ne libère plus un camion en route,
-- et changer de véhicule (ou supprimer la mission) libère l'ancien.
create or replace function refresh_vehicle_status(v uuid) returns void
language sql security definer set search_path = public as $$
  update vehicles x set status = case
      when exists (select 1 from missions m where m.vehicle_id = v and m.status in ('en_route','paused')) then 'on_trip'
      when x.status = 'on_trip' then 'available'
      else x.status end
  where x.id = v
$$;
revoke all on function refresh_vehicle_status(uuid) from public, anon, authenticated;

create or replace function sync_vehicle_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op <> 'INSERT' and old.vehicle_id is not null and (tg_op = 'DELETE' or old.vehicle_id is distinct from new.vehicle_id) then
    if old.status in ('en_route','paused') then perform refresh_vehicle_status(old.vehicle_id); end if;
  end if;
  if tg_op <> 'DELETE' and new.vehicle_id is not null
     and (new.status in ('en_route','paused') or (tg_op = 'UPDATE' and old.status in ('en_route','paused'))) then
    perform refresh_vehicle_status(new.vehicle_id);
  end if;
  return null;
end $$;
drop trigger if exists missions_vehicle_status on missions;
create trigger missions_vehicle_status after insert or delete or update of status, vehicle_id on missions
  for each row execute function sync_vehicle_status();
-- Véhicules en route affichés « disponibles » à tort
update vehicles v set status = 'on_trip' where v.status = 'available'
  and exists (select 1 from missions m where m.vehicle_id = v.id and m.status in ('en_route','paused'));

-- ---------- Bourse de fret ----------
-- Celui qui a fait une proposition continue de voir l'annonce une fois clôturée.
create or replace function my_deal_on(post uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from freight_deals where post_id = post and from_company_id = my_company()) $$;
revoke all on function my_deal_on(uuid) from public, anon;
grant execute on function my_deal_on(uuid) to authenticated;
drop policy if exists "deal party read" on freight_posts;
create policy "deal party read" on freight_posts for select using (is_office() and my_deal_on(id));

-- Accepter passe par accept_deal() (commission, commande) : en direct, on peut seulement refuser une proposition reçue.
create or replace function guard_freight() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and not is_platform_admin() then
    if tg_table_name = 'freight_deals' then
      if (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') or old.status <> 'sent' or new.status <> 'declined' then
        raise exception 'deal_locked';
      end if;
    elsif (new.company_id, new.company_name) is distinct from (old.company_id, old.company_name) then
      raise exception 'post_owner_locked';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists aa_guard on freight_deals;
create trigger aa_guard before update on freight_deals for each row execute function guard_freight();
drop trigger if exists aa_guard on freight_posts;
create trigger aa_guard before update on freight_posts for each row execute function guard_freight();

-- ---------- Support et annonces ----------
-- Une réponse du client rouvre son ticket (il restait « fermé » et passait inaperçu).
create or replace function reopen_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.is_staff then update support_tickets set status = 'open' where id = new.ticket_id and status <> 'open'; end if;
  return null;
end $$;
revoke all on function reopen_ticket() from public, anon, authenticated;
drop trigger if exists reopen on ticket_messages;
create trigger reopen after insert on ticket_messages for each row execute function reopen_ticket();

-- Une annonce « Maroc » ou « international » n'est lue que par les sociétés concernées.
create or replace function my_country() returns text
language sql stable security definer set search_path = public as $$ select country from companies where id = my_company() $$;
revoke all on function my_country() from public, anon;
grant execute on function my_country() to authenticated;
drop policy if exists "everyone reads" on announcements;
drop policy if exists "audience reads" on announcements;
create policy "audience reads" on announcements for select using (
  is_platform_admin() or audience = 'all' or (audience = 'MA' and my_country() = 'MA') or (audience = 'intl' and my_country() <> 'MA'));

-- ---------- Factures : numérotation sans trou ----------
-- Le numéro proposé n'est consommé qu'à l'enregistrement (avant : à l'ouverture du formulaire, même annulé).
create or replace function consume_invoice_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update company_settings set invoice_next = invoice_next + 1
   where company_id = new.company_id and new.number = invoice_prefix || lpad(invoice_next::text, greatest(4, length(invoice_next::text)), '0');
  return null;
end $$;
revoke all on function consume_invoice_number() from public, anon, authenticated;
drop trigger if exists consume_number on invoices;
create trigger consume_number after insert on invoices for each row execute function consume_invoice_number();

-- ---------- Fin de l'essai ----------
-- L'essai ouvre tout jusqu'à sa date de fin, pas au-delà.
create or replace function in_trial(c companies) returns boolean
language sql stable set search_path = public as
$$ select c.status = 'trial' and (c.trial_ends_at is null or c.trial_ends_at >= current_date) $$;

create or replace function my_plan() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'status', case when c.status = 'trial' and not in_trial(c) then 'active' else c.status end,
                            'features', to_jsonb(p.features), 'vehicle_limit', p.vehicle_limit, 'user_limit', p.user_limit)
  from companies c join plans p on p.id = c.plan_id where c.id = my_company()
$$;
create or replace function has_feature(f text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select in_trial(c) or f = any(p.features) from companies c join plans p on p.id = c.plan_id where c.id = my_company()), false)
$$;
create or replace function plan_room(p_company uuid, p_what text, p_except uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select in_trial(c) or case p_what
      when 'vehicles' then p.vehicle_limit is null or (select count(*) from vehicles v where v.company_id = c.id and v.id is distinct from p_except) < p.vehicle_limit
      else p.user_limit is null or (select count(*) from profiles m where m.company_id = c.id and m.active and m.id is distinct from p_except) < p.user_limit end
    from companies c join plans p on p.id = c.plan_id where c.id = p_company), true)
$$;

-- ---------- Emails ----------
-- Le même message de bienvenue partait quatre fois (jours 0, 1, 3 et 7) : une seule fois suffit.
update automation_workflows set steps = '{0}' where key = 'welcome' and steps = '{0,1,3,7}';

-- ---------- Page d'accueil : demande de démonstration ----------
-- Seule écriture ouverte sans compte : longueurs limitées, 5 envois par heure et par adresse, 200 par jour au total.
create or replace function request_demo(p_company text, p_name text, p_email text, p_phone text default null, p_fleet integer default null, p_lang text default 'fr') returns void
language plpgsql security definer set search_path = public as $$
declare v_ip text := coalesce(split_part(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ',', 1), 'inconnue');
begin
  if length(btrim(coalesce(p_company, ''))) < 2 or length(btrim(coalesce(p_name, ''))) < 2
     or length(coalesce(p_email, '')) > 120 or coalesce(p_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_input'; end if;
  if not hit_rate_limit('demo:' || md5(v_ip), 5, 3600) or not hit_rate_limit('demo:all', 200, 86400) then raise exception 'rate_limited'; end if;
  insert into leads (company_name, contact_name, email, phone, fleet_size, source, notes)
  values (left(btrim(p_company), 120), left(btrim(p_name), 120), lower(btrim(p_email)), left(btrim(p_phone), 40),
          case when p_fleet between 1 and 100000 then p_fleet end, 'web', 'Langue : ' || case when p_lang in ('fr','ar','en','es') then p_lang else 'fr' end);
end $$;
revoke all on function request_demo(text, text, text, text, integer, text) from public;
grant execute on function request_demo(text, text, text, text, integer, text) to anon, authenticated;

-- ---------- Temps réel : la bourse se met à jour sans recharger ----------
do $$ declare t text; begin
  foreach t in array array['freight_posts','freight_deals'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
