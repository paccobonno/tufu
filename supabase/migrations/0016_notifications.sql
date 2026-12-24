-- 0016 : centre de notifications (cloche en haut à droite), un flux par type de compte.
-- Une ligne par destinataire. Le texte n'est pas stocké : « kind » + « params » sont traduits à l'affichage (clés nt.*).
--   scope 'app'      : membres d'une société (propriétaire, opérateur, chauffeur) ; audience = rôle au moment de l'envoi.
--   scope 'platform' : administrateurs de la plateforme (portail, double authentification exigée).
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid references companies(id) on delete cascade,
  scope text not null default 'app' check (scope in ('app','platform')),
  audience user_role,
  kind text not null,
  tone text not null default 'info' check (tone in ('info','good','warn','bad')),
  params jsonb not null default '{}',
  link text,
  dedupe text,                       -- évite de répéter la même alerte à la même personne
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_feed on notifications (user_id, scope, created_at desc);
create unique index if not exists notifications_once on notifications (user_id, scope, dedupe) where dedupe is not null;

alter table notifications enable row level security;
-- Lecture seule de ses propres notifications ; un changement de rôle ou de société masque les anciennes.
-- Aucune règle d'écriture : tout passe par les fonctions ci-dessous.
drop policy if exists "own app" on notifications;
create policy "own app" on notifications for select
  using (scope = 'app' and user_id = auth.uid() and company_id = my_company() and audience = my_role());
drop policy if exists "own platform" on notifications;
create policy "own platform" on notifications for select
  using (scope = 'platform' and user_id = auth.uid() and is_platform_admin());

-- Marquer comme lu : une liste d'identifiants, ou tout le flux (p_ids null).
create or replace function mark_notifications_read(p_scope text, p_ids uuid[] default null) returns void
language sql security definer set search_path = public as $$
  update notifications set read_at = now()
  where user_id = auth.uid() and scope = p_scope and read_at is null and (p_ids is null or id = any(p_ids))
$$;
revoke all on function mark_notifications_read(text, uuid[]) from public, anon;
grant execute on function mark_notifications_read(text, uuid[]) to authenticated;

-- ---------- Envoi (interne) ----------
-- L'auteur de l'action n'est jamais notifié de sa propre action.
create or replace function notify_company(p_company uuid, p_roles user_role[], p_kind text, p_tone text, p_params jsonb, p_link text, p_dedupe text default null)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, company_id, scope, audience, kind, tone, params, link, dedupe)
  select p.id, p.company_id, 'app', p.role, p_kind, p_tone, jsonb_strip_nulls(p_params), p_link, p_dedupe
  from profiles p
  where p.company_id = p_company and p.active and p.role = any(p_roles) and p.id is distinct from auth.uid()
  on conflict do nothing
$$;
create or replace function notify_user(p_user uuid, p_kind text, p_tone text, p_params jsonb, p_link text, p_dedupe text default null)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, company_id, scope, audience, kind, tone, params, link, dedupe)
  select p.id, p.company_id, 'app', p.role, p_kind, p_tone, jsonb_strip_nulls(p_params), p_link, p_dedupe
  from profiles p where p.id = p_user and p.active and p.id is distinct from auth.uid()
  on conflict do nothing
$$;
create or replace function notify_platform(p_company uuid, p_kind text, p_tone text, p_params jsonb, p_link text, p_dedupe text default null)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, company_id, scope, kind, tone, params, link, dedupe)
  select a.user_id, p_company, 'platform', p_kind, p_tone, jsonb_strip_nulls(p_params), p_link, p_dedupe
  from platform_admins a where a.user_id is distinct from auth.uid()
  on conflict do nothing
$$;
revoke all on function notify_company(uuid, user_role[], text, text, jsonb, text, text) from public, anon, authenticated;
revoke all on function notify_user(uuid, text, text, jsonb, text, text) from public, anon, authenticated;
revoke all on function notify_platform(uuid, text, text, jsonb, text, text) from public, anon, authenticated;

-- ---------- Événements ----------
-- Une erreur de notification ne doit jamais bloquer l'action métier : elle est seulement journalisée.
create or replace function notify_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  office constant user_role[] := '{owner,operator}';
  owners constant user_role[] := '{owner}';
  j jsonb; u uuid; c uuid; txt text; r record;
begin
  if tg_table_name = 'missions' then
    j := jsonb_build_object('ref', new.ref, 'from', new.origin, 'to', new.destination, 'date', new.planned_at);
    select user_id into u from drivers where id = new.driver_id;
    if tg_op = 'INSERT' then
      if new.status = 'planned' then
        perform notify_company(new.company_id, office, 'mission_new', 'info', j, '/missions');
        if u is not null then perform notify_user(u, 'mission_assigned', 'info', j, null); end if;
      end if;
      return null;
    end if;
    if new.status is distinct from old.status then
      if new.status = 'en_route' then
        txt := case when old.status = 'paused' then 'mission_resumed' else 'mission_started' end;
        perform notify_company(new.company_id, office, txt, 'info', j, '/missions');
      elsif new.status = 'paused' then
        perform notify_company(new.company_id, office, 'mission_paused', 'warn', j, '/missions');
      elsif new.status = 'delivered' then
        perform notify_company(new.company_id, office, 'mission_delivered', 'good', j, '/missions');
      elsif new.status = 'cancelled' then
        j := j || jsonb_build_object('reason', new.cancel_reason);
        perform notify_company(new.company_id, office, 'mission_cancelled', 'bad', j, '/missions');
        if u is not null then perform notify_user(u, 'mission_cancelled', 'bad', j, null); end if;
      end if;
    end if;
    if new.status not in ('delivered','cancelled') then
      if new.driver_id is distinct from old.driver_id then
        if u is not null then perform notify_user(u, 'mission_assigned', 'info', j, null); end if;
        select user_id into u from drivers where id = old.driver_id;
        if u is not null then perform notify_user(u, 'mission_unassigned', 'warn', j, null); end if;
      elsif u is not null and (new.origin, new.destination, new.planned_at, new.vehicle_id)
            is distinct from (old.origin, old.destination, old.planned_at, old.vehicle_id) then
        perform notify_user(u, 'mission_changed', 'warn', j, null);
      end if;
    end if;

  elsif tg_table_name = 'mission_documents' then
    select ref into txt from missions where id = new.mission_id;
    -- une seule notification par mission et par heure, même si le chauffeur envoie plusieurs photos
    perform notify_company(new.company_id, office, 'mission_doc', 'info', jsonb_build_object('ref', txt), '/missions',
      'doc:' || new.mission_id || ':' || to_char(now(), 'YYYYMMDDHH24'));

  elsif tg_table_name = 'deletion_requests' then
    j := jsonb_build_object('label', new.label);
    if tg_op = 'INSERT' then
      perform notify_company(new.company_id, owners, 'deletion_requested', 'warn', j, '/requests', 'del:' || new.id);
    elsif new.status is distinct from old.status and new.status in ('approved','rejected') then
      perform notify_user(new.requested_by, 'deletion_' || new.status, case new.status when 'approved' then 'good' else 'bad' end, j, '/requests');
    end if;

  elsif tg_table_name = 'freight_deals' then
    select p.company_id, p.origin, p.destination into r from freight_posts p where p.id = new.post_id;
    j := jsonb_build_object('company', new.from_company_name, 'from', r.origin, 'to', r.destination, 'amount', new.price,
      'currency', (select currency from companies where id = r.company_id));
    if tg_op = 'INSERT' then
      perform notify_company(r.company_id, office, 'deal_received', 'info', j, '/market');
    elsif new.status is distinct from old.status and new.status in ('accepted','declined') then
      perform notify_company(new.from_company_id, office, 'deal_' || new.status, case new.status when 'accepted' then 'good' else 'bad' end, j - 'company', '/market');
    end if;

  elsif tg_table_name = 'invoices' then
    if new.status is distinct from old.status and new.kind = 'invoice' then
      select name into txt from clients where id = new.client_id;
      j := jsonb_build_object('number', new.number, 'client', coalesce(txt, '—'), 'amount', new.amount_ttc,
        'currency', (select currency from companies where id = new.company_id));
      if new.status = 'paid' then perform notify_company(new.company_id, owners, 'invoice_paid', 'good', j, '/billing');
      elsif new.status = 'overdue' then perform notify_company(new.company_id, owners, 'invoice_overdue', 'bad', j, '/billing', 'overdue:' || new.id);
      end if;
    end if;

  elsif tg_table_name = 'platform_invoices' then
    if new.status = 'open' then
      perform notify_company(new.company_id, owners, 'sub_invoice', 'info',
        jsonb_build_object('number', new.number, 'amount', new.amount, 'currency', new.currency, 'date', new.due_at), '/subscription');
    end if;

  elsif tg_table_name = 'payments' then
    if new.purpose = 'subscription' and new.status in ('paid','failed') and (tg_op = 'INSERT' or new.status is distinct from old.status) then
      select name into txt from companies where id = new.company_id;
      j := jsonb_build_object('company', txt, 'amount', new.amount, 'currency', new.currency);
      perform notify_company(new.company_id, owners, 'sub_' || new.status, case new.status when 'paid' then 'good' else 'bad' end, j, '/subscription');
      perform notify_platform(new.company_id, 'p_payment_' || new.status, case new.status when 'paid' then 'good' else 'bad' end, j, '/admin/payments');
    end if;

  elsif tg_table_name = 'companies' then
    if tg_op = 'INSERT' then
      perform notify_platform(new.id, 'p_company_new', 'good', jsonb_build_object('company', new.name), '/admin/tenants/' || new.id);
    elsif new.status is distinct from old.status and new.status in ('active','past_due','suspended') then
      txt := case new.status when 'active' then 'good' when 'past_due' then 'warn' else 'bad' end;
      perform notify_company(new.id, owners, 'account_' || new.status, txt, '{}', '/subscription');
      perform notify_platform(new.id, 'p_company_' || new.status, txt, jsonb_build_object('company', new.name), '/admin/tenants/' || new.id);
    end if;

  elsif tg_table_name = 'support_tickets' then
    select name into txt from companies where id = new.company_id;
    perform notify_platform(new.company_id, 'p_ticket_new', case new.priority when 'high' then 'bad' else 'warn' end,
      jsonb_build_object('company', txt, 'subject', new.subject), '/admin/support', 'ticket:' || new.id);

  elsif tg_table_name = 'ticket_messages' then
    select t.company_id, t.subject, co.name into r from support_tickets t join companies co on co.id = t.company_id where t.id = new.ticket_id;
    c := r.company_id;
    if new.is_staff then
      perform notify_company(c, office, 'ticket_reply', 'info', jsonb_build_object('subject', r.subject), '/support');
    elsif exists (select 1 from ticket_messages m where m.ticket_id = new.ticket_id and m.id <> new.id) then
      -- le premier message accompagne l'ouverture du ticket, déjà notifiée
      perform notify_platform(c, 'p_ticket_reply', 'info', jsonb_build_object('company', r.name, 'subject', r.subject), '/admin/support');
    end if;

  elsif tg_table_name = 'announcements' then
    for c in select id from companies where new.audience = 'all' or (new.audience = 'MA') = (country = 'MA') loop
      perform notify_company(c, office, 'announcement', 'info', jsonb_build_object('title', new.title), '/');
    end loop;

  elsif tg_table_name = 'leads' then
    perform notify_platform(null, 'p_lead_new', 'info', jsonb_build_object('company', new.company_name), '/admin/leads');

  elsif tg_table_name = 'incidents' then
    perform notify_platform(null, 'p_incident', 'bad', jsonb_build_object('title', new.title), '/admin/security');
  end if;
  return null;
exception when others then
  raise warning 'notify_event(%) : %', tg_table_name, sqlerrm;
  return null;
end $$;
revoke all on function notify_event() from public, anon, authenticated;

create or replace trigger zz_notify after insert or update on missions for each row execute function notify_event();
create or replace trigger zz_notify after insert on mission_documents for each row execute function notify_event();
create or replace trigger zz_notify after insert or update of status on deletion_requests for each row execute function notify_event();
create or replace trigger zz_notify after insert or update of status on freight_deals for each row execute function notify_event();
create or replace trigger zz_notify after update of status on invoices for each row execute function notify_event();
create or replace trigger zz_notify after insert on platform_invoices for each row execute function notify_event();
create or replace trigger zz_notify after insert or update of status on payments for each row execute function notify_event();
create or replace trigger zz_notify after insert or update of status on companies for each row execute function notify_event();
create or replace trigger zz_notify after insert on support_tickets for each row execute function notify_event();
create or replace trigger zz_notify after insert on ticket_messages for each row execute function notify_event();
create or replace trigger zz_notify after insert on announcements for each row execute function notify_event();
create or replace trigger zz_notify after insert on leads for each row execute function notify_event();
create or replace trigger zz_notify after insert on incidents for each row execute function notify_event();

-- ---------- Alertes quotidiennes (échéances) ----------
-- Chaque alerte est envoyée une fois à l'approche de l'échéance, puis une fois quand elle est dépassée.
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
  -- Permis des chauffeurs : bureau et chauffeur concerné
  for r in
    select d.id, d.company_id, d.user_id, d.full_name, d.license_until as until
    from drivers d left join company_settings s on s.company_id = d.company_id
    where d.license_until <= current_date + coalesce(s.alert_days, 30)
  loop
    k := case when r.until < current_date then 'license_expired' else 'license_soon' end;
    perform notify_company(r.company_id, '{owner,operator}', k, case k when 'license_expired' then 'bad' else 'warn' end,
      jsonb_build_object('driver', r.full_name, 'date', r.until), '/drivers', k || ':' || r.id || ':' || r.until);
    if r.user_id is not null then
      perform notify_user(r.user_id, 'my_' || k, case k when 'license_expired' then 'bad' else 'warn' end,
        jsonb_build_object('date', r.until), null, 'my_' || k || ':' || r.until);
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

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tufu-notifications', '15 6 * * *', 'select public.notify_daily_alerts()');
  end if;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notifications') then
    alter publication supabase_realtime add table notifications;
  end if;
end $$;

-- Premier remplissage : les alertes déjà en cours apparaissent tout de suite.
select notify_daily_alerts();
