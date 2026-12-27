-- 0025 : papiers des chauffeurs, IF des sous-traitants, missions détaillées sur les factures, suppression d'un membre.

-- ---------- Chauffeurs : CIN, visite médicale (yeux), carte professionnelle ----------
alter table drivers add column if not exists cin text;
alter table drivers add column if not exists cin_until date;
alter table drivers add column if not exists medical_until date;         -- visite médicale, contrôle de la vue
alter table drivers add column if not exists pro_card_number text;
alter table drivers add column if not exists pro_card_until date;

-- ---------- Sous-traitants : identifiant fiscal ----------
alter table subcontractors add column if not exists if_number text;

-- ---------- Factures : missions détaillées ----------
-- Une mission et sa facture sont toujours de la même société, et une mission n'est facturée qu'une fois.
create or replace function guard_invoice_mission() returns trigger
language plpgsql security definer set search_path = public as $$
declare i invoices; m missions;
begin
  select * into i from invoices where id = new.invoice_id;
  select * into m from missions where id = new.mission_id for update;
  if i.company_id is distinct from m.company_id then raise exception 'invalid_input'; end if;
  if i.kind = 'invoice' and exists (
    select 1 from invoice_missions x join invoices o on o.id = x.invoice_id
    where x.mission_id = new.mission_id and x.invoice_id <> new.invoice_id and o.kind = 'invoice' and o.status <> 'cancelled')
  then raise exception 'mission_already_invoiced'; end if;
  return new;
end $$;
revoke all on function guard_invoice_mission() from public, anon, authenticated;
drop trigger if exists guard_link on invoice_missions;
create trigger guard_link before insert or update on invoice_missions for each row execute function guard_invoice_mission();

-- Remplace d'un coup les missions d'une facture (droits : RLS « owner manage »).
create or replace function set_invoice_missions(inv uuid, ids uuid[]) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if not exists (select 1 from invoices where id = inv and company_id = my_company()) or not is_owner() then raise exception 'invalid_input'; end if;
  delete from invoice_missions where invoice_id = inv and not (mission_id = any (coalesce(ids, '{}')));
  insert into invoice_missions (invoice_id, mission_id) select inv, x from unnest(coalesce(ids, '{}')) x on conflict do nothing;
end $$;
revoke all on function set_invoice_missions(uuid, uuid[]) from public, anon;
grant execute on function set_invoice_missions(uuid, uuid[]) to authenticated;

-- ---------- Suppression d'un membre ----------
-- Le compte disparaît ; ce qu'il a créé reste, sans auteur. Avant, ces liens empêchaient toute suppression.
do $$
declare x record;
begin
  for x in
    select c.conname, c.conrelid::regclass::text as tbl, a.attname as col
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype = 'a'
      and c.connamespace = 'public'::regnamespace and array_length(c.conkey, 1) = 1
  loop
    execute format('alter table %s alter column %I drop not null', x.tbl, x.col);
    execute format('alter table %s drop constraint %I', x.tbl, x.conname);
    execute format('alter table %s add constraint %I foreign key (%I) references auth.users(id) on delete set null', x.tbl, x.conname, x.col);
  end loop;
end $$;

-- Les fichiers envoyés par le membre (documents, signatures) restent à la société. Réservé au serveur.
create or replace function release_member_files(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'objects' and column_name = 'owner') then
    execute 'update storage.objects set owner = null where owner = $1' using uid;
  end if;
exception when others then
  raise warning 'release_member_files : %', sqlerrm;
end $$;
revoke all on function release_member_files(uuid) from public, anon, authenticated;
grant execute on function release_member_files(uuid) to service_role;

-- ---------- Alertes quotidiennes : tous les papiers des chauffeurs ----------
create or replace function notify_daily_alerts() returns void
language plpgsql security definer set search_path = public as $$
declare r record; k text;
begin
  -- Papiers des véhicules : assurance, visite technique, agrément, vignette
  for r in
    select v.id, v.company_id, v.plate, d.paper, d.until
    from vehicles v left join company_settings s on s.company_id = v.company_id
    cross join lateral (values ('insurance', v.insurance_until), ('inspection', v.inspection_until),
                               ('agrement', v.agrement_until), ('vignette', v.vignette_until)) d(paper, until)
    where d.until <= current_date + coalesce(s.alert_days, 30)
  loop
    k := case when r.until < current_date then 'paper_expired' else 'paper_soon' end;
    perform notify_company(r.company_id, '{owner,operator}', k, case k when 'paper_expired' then 'bad' else 'warn' end,
      jsonb_build_object('plate', r.plate, 'paper', r.paper, 'date', r.until), '/fleet/' || r.id, k || ':' || r.id || ':' || r.paper || ':' || r.until);
  end loop;
  -- Papiers des chauffeurs : permis, CIN, visite médicale (yeux), carte professionnelle. Bureau et chauffeur concerné.
  for r in
    select d.id, d.company_id, d.user_id, d.full_name, p.paper, p.until
    from drivers d left join company_settings s on s.company_id = d.company_id
    cross join lateral (values ('license', d.license_until), ('cin', d.cin_until), ('medical', d.medical_until), ('proCard', d.pro_card_until)) p(paper, until)
    where p.until <= current_date + coalesce(s.alert_days, 30)
  loop
    k := (case when r.paper = 'license' then 'license' else 'driver_paper' end) || (case when r.until < current_date then '_expired' else '_soon' end);
    -- même clé qu'avant pour le permis : une alerte déjà envoyée ne revient pas
    perform notify_company(r.company_id, '{owner,operator}', k, case when r.until < current_date then 'bad' else 'warn' end,
      jsonb_build_object('driver', r.full_name, 'date', r.until) || case when r.paper = 'license' then '{}'::jsonb else jsonb_build_object('paper', r.paper) end,
      '/drivers', k || ':' || r.id || ':' || case when r.paper = 'license' then '' else r.paper || ':' end || r.until);
    if r.user_id is not null then
      perform notify_user(r.user_id, 'my_' || k, case when r.until < current_date then 'bad' else 'warn' end,
        jsonb_build_object('date', r.until) || case when r.paper = 'license' then '{}'::jsonb else jsonb_build_object('paper', r.paper) end,
        null, 'my_' || k || ':' || case when r.paper = 'license' then '' else r.paper || ':' end || r.until);
    end if;
  end loop;
  -- Factures échues non réglées : propriétaire seulement
  for r in
    select i.id, i.company_id, i.number, i.amount_ttc, coalesce(c.name, '—') client, co.currency
    from invoices i join companies co on co.id = i.company_id left join clients c on c.id = i.client_id
    where i.kind = 'invoice' and (i.status = 'overdue' or (i.status = 'sent' and i.due_at < current_date))
  loop
    perform notify_company(r.company_id, '{owner}', 'invoice_overdue', 'bad',
      jsonb_build_object('number', r.number, 'client', r.client, 'amount', r.amount_ttc, 'currency', r.currency), '/billing', 'overdue:' || r.id);
  end loop;
  -- Missions prévues mais pas démarrées (7 derniers jours)
  for r in
    select id, company_id, ref, origin, destination, planned_at from missions
    where status = 'planned' and planned_at::date < current_date and planned_at::date >= current_date - 7
  loop
    perform notify_company(r.company_id, '{owner,operator}', 'mission_late', 'warn',
      jsonb_build_object('ref', r.ref, 'from', r.origin, 'to', r.destination, 'date', r.planned_at), '/missions', 'late:' || r.id || ':' || r.planned_at::date);
  end loop;
  -- Fin d'essai dans 3 jours ou moins
  for r in select id, trial_ends_at from companies where status = 'trial' and trial_ends_at between current_date and current_date + 3 loop
    perform notify_company(r.id, '{owner}', 'trial_ending', 'warn', jsonb_build_object('date', r.trial_ends_at), '/subscription', 'trial:' || r.trial_ends_at);
  end loop;
  -- Demandes et tickets encore en attente (utile au premier lancement)
  for r in select id, company_id, label from deletion_requests where status = 'pending' loop
    perform notify_company(r.company_id, '{owner}', 'deletion_requested', 'warn', jsonb_build_object('label', r.label), '/requests', 'del:' || r.id);
  end loop;
  for r in select t.id, t.company_id, t.subject, t.priority, c.name from support_tickets t join companies c on c.id = t.company_id where t.status = 'open' loop
    perform notify_platform(r.company_id, 'p_ticket_new', case r.priority when 'high' then 'bad' else 'warn' end,
      jsonb_build_object('company', r.name, 'subject', r.subject), '/admin/support', 'ticket:' || r.id);
  end loop;
  -- Ménage : les notifications déjà lues, sauf alertes dédoublonnées (sinon elles reviendraient), puis tout après un an
  delete from notifications where (read_at < now() - interval '60 days' and dedupe is null) or created_at < now() - interval '1 year';
end $$;
revoke all on function notify_daily_alerts() from public, anon, authenticated;
