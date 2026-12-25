-- 0017 : changement d'offre demandé par le propriétaire et validé par la plateforme.
-- « now »  : l'offre change dès l'approbation. Seule la différence de prix du mois est facturée :
--            ajoutée à la facture du mois si elle n'est pas payée, sinon facture complémentaire.
--            En cas de baisse : facture du mois réduite, ou avoir déduit des prochaines factures.
-- « next » : l'offre change à la prochaine facturation (1er du mois suivant, ou fin d'essai).
-- Les fonctions et limites de l'offre sont désormais appliquées ; pendant l'essai, tout est ouvert.

-- ---------- Une société ne modifie pas elle-même son offre, son statut ou son avoir ----------
alter table companies add column if not exists credit_balance numeric not null default 0 check (credit_balance >= 0);

create or replace function guard_company_billing() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_platform_admin()
     and (new.plan_id, new.status, new.trial_ends_at, new.currency, new.gateway, new.country, new.credit_balance)
         is distinct from (old.plan_id, old.status, old.trial_ends_at, old.currency, old.gateway, old.country, old.credit_balance) then
    raise exception 'billing_fields_locked';
  end if;
  return new;
end $$;
drop trigger if exists companies_billing_guard on companies;
create trigger companies_billing_guard before update on companies for each row execute function guard_company_billing();

-- ---------- Factures d'abonnement : facture du mois + complément de changement d'offre ----------
alter table platform_invoices add column if not exists kind text not null default 'subscription' check (kind in ('subscription','plan_change'));
-- Détail lisible : [{ "kind": "plan_change", "from": "starter", "to": "pro", "amount": 1000 }, { "kind": "credit", "amount": -200 }]
alter table platform_invoices add column if not exists lines jsonb not null default '[]';
alter table platform_invoices drop constraint if exists platform_invoices_company_id_period_start_key;
create unique index if not exists platform_invoices_month on platform_invoices (company_id, period_start) where kind = 'subscription';

-- Un avoir est déduit automatiquement de la facture suivante
create or replace function apply_company_credit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_credit numeric; v_used numeric;
begin
  select credit_balance into v_credit from companies where id = new.company_id for update;
  v_used := least(coalesce(v_credit, 0), new.amount);
  if v_used > 0 and new.status = 'open' then
    new.amount := new.amount - v_used;
    new.lines := new.lines || jsonb_build_array(jsonb_build_object('kind', 'credit', 'amount', -v_used));
    if new.amount = 0 then new.status := 'paid'; new.paid_at := now(); end if;
    update companies set credit_balance = credit_balance - v_used where id = new.company_id;
  end if;
  return new;
end $$;
revoke all on function apply_company_credit() from public, anon, authenticated;
drop trigger if exists platform_invoices_credit on platform_invoices;
create trigger platform_invoices_credit before insert on platform_invoices for each row execute function apply_company_credit();

-- ---------- Demandes ----------
create table if not exists plan_changes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  from_plan text not null references plans(id),
  to_plan text not null references plans(id),
  timing text not null check (timing in ('now','next')),
  status text not null default 'pending' check (status in ('pending','approved','applied','rejected','cancelled')),
  note text, admin_note text,
  effective_on date,                 -- date d'application prévue (demande « next » approuvée)
  amount numeric, currency text,     -- différence facturée (+) ou créditée (−)
  invoice_id uuid references platform_invoices(id) on delete set null,
  requested_by uuid references auth.users(id) on delete set null,
  decided_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), decided_at timestamptz, applied_at timestamptz
);
create index if not exists plan_changes_company on plan_changes (company_id, created_at desc);
create unique index if not exists plan_changes_one_open on plan_changes (company_id) where status in ('pending','approved');
alter table plan_changes enable row level security;
-- Lecture seulement : toute écriture passe par les fonctions ci-dessous
drop policy if exists "owner reads" on plan_changes;
create policy "owner reads" on plan_changes for select using (company_id = my_company() and is_owner());
drop policy if exists "admin reads" on plan_changes;
create policy "admin reads" on plan_changes for select using (is_platform_admin());

create or replace function plan_price(p_plan text, p_currency text) returns numeric
language sql stable security definer set search_path = public as $$
  select case p_currency when 'MAD' then price_mad when 'EUR' then price_eur else price_usd end from plans where id = p_plan
$$;

-- Facture du mois en cours, si elle existe
create or replace function current_platform_invoice(p_company uuid) returns platform_invoices
language sql stable security definer set search_path = public as $$
  select * from platform_invoices where company_id = p_company and kind = 'subscription'
    and period_start = date_trunc('month', current_date)::date and status <> 'void' limit 1
$$;
revoke all on function current_platform_invoice(uuid) from public, anon, authenticated;

-- Une facture ne peut être modifiée que si elle n'est pas payée et qu'aucun paiement n'est en train de se faire dessus
create or replace function invoice_editable(i platform_invoices) returns boolean
language sql stable security definer set search_path = public as $$
  select i.id is not null and i.status in ('open','failed') and not exists (
    select 1 from payments p where p.platform_invoice_id = i.id and p.status = 'pending' and p.created_at > now() - interval '1 hour')
$$;
revoke all on function invoice_editable(platform_invoices) from public, anon, authenticated;

create or replace function next_billing_date(p_company uuid) returns date
language sql stable security definer set search_path = public as $$
  select case when status = 'trial' and trial_ends_at > current_date then trial_ends_at
              else (date_trunc('month', current_date) + interval '1 month')::date end from companies where id = p_company
$$;
revoke all on function next_billing_date(uuid) from public, anon, authenticated;

-- Ce que donnera le changement, affiché avant la demande et avant l'approbation
create or replace function plan_change_quote(p_plan text, p_company uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c companies; inv platform_invoices; pl plans; d numeric; v_company uuid; v integer; u integer;
begin
  v_company := case when p_company is not null and is_platform_admin() then p_company when is_owner() then my_company() end;
  select * into c from companies where id = v_company;
  select * into pl from plans where id = p_plan;
  if c.id is null or pl.id is null then raise exception 'not_allowed'; end if;
  d := plan_price(p_plan, c.currency) - plan_price(c.plan_id, c.currency);
  inv := current_platform_invoice(c.id);
  select count(*) into v from vehicles where company_id = c.id;
  select count(*) into u from profiles where company_id = c.id and active;
  return jsonb_build_object('from', c.plan_id, 'to', p_plan, 'currency', c.currency, 'difference', d,
    -- none : pas encore de facture ce mois-ci (essai) ; update : facture du mois modifiée ; invoice : complément ; credit : avoir
    'effect', case when inv.id is null or d = 0 then 'none' when invoice_editable(inv) then 'update' when d > 0 then 'invoice' else 'credit' end,
    'next_date', next_billing_date(c.id), 'vehicles', v, 'users', u, 'vehicle_limit', pl.vehicle_limit, 'user_limit', pl.user_limit,
    'fits', v <= coalesce(pl.vehicle_limit, v) and u <= coalesce(pl.user_limit, u));
end $$;
revoke all on function plan_change_quote(text, uuid) from public, anon;
grant execute on function plan_change_quote(text, uuid) to authenticated;

-- Notifications : ici la personne qui agit est aussi prévenue si elle a les deux rôles (propriétaire et plateforme)
create or replace function notify_plan(p plan_changes, p_kind text, p_tone text, p_platform boolean) returns void
language plpgsql security definer set search_path = public as $$
declare j jsonb;
begin
  j := jsonb_strip_nulls(jsonb_build_object('company', (select name from companies where id = p.company_id),
    'from', (select name from plans where id = p.from_plan), 'to', (select name from plans where id = p.to_plan),
    'date', p.effective_on, 'reason', case when p_platform then p.note else p.admin_note end));
  if p_platform then
    insert into notifications (user_id, company_id, scope, kind, tone, params, link)
      select user_id, p.company_id, 'platform', p_kind, p_tone, j, '/admin/payments' from platform_admins;
  else
    insert into notifications (user_id, company_id, scope, audience, kind, tone, params, link)
      select id, company_id, 'app', role, p_kind, p_tone, j, '/subscription' from profiles
      where company_id = p.company_id and role = 'owner' and active;
  end if;
exception when others then raise warning 'notify_plan : %', sqlerrm;
end $$;
revoke all on function notify_plan(plan_changes, text, text, boolean) from public, anon, authenticated;

-- ---------- Application ----------
create or replace function apply_plan_change(p_id uuid) returns plan_changes
language plpgsql security definer set search_path = public as $$
declare r plan_changes; c companies; inv platform_invoices; d numeric; line jsonb; n integer; v_inv uuid; v_left numeric;
begin
  select * into r from plan_changes where id = p_id and status in ('pending','approved') for update;
  if not found then raise exception 'request_not_found'; end if;
  select * into c from companies where id = r.company_id for update;
  d := plan_price(r.to_plan, c.currency) - plan_price(c.plan_id, c.currency);
  inv := current_platform_invoice(c.id);
  if inv.id is null then d := 0; end if;   -- rien de facturé ce mois-ci : la prochaine facture sera au nouveau tarif
  line := jsonb_build_object('kind', 'plan_change', 'from', c.plan_id, 'to', r.to_plan, 'amount', d);

  if d <> 0 and invoice_editable(inv) then
    -- facture du mois non payée : on y ajoute (ou retire) la différence
    v_left := inv.amount + d;
    update platform_invoices set plan_id = r.to_plan, amount = greatest(v_left, 0), lines = lines || line,
      status = case when v_left <= 0 then 'paid' else status end, paid_at = case when v_left <= 0 then now() else paid_at end
      where id = inv.id;
    v_inv := inv.id;
    if v_left < 0 then update companies set credit_balance = credit_balance - v_left where id = c.id; end if;
  elsif d > 0 then
    select count(*) + 1 into n from platform_invoices where company_id = c.id and period_start = inv.period_start and kind = 'plan_change';
    insert into platform_invoices (company_id, number, plan_id, period_start, period_end, amount, currency, due_at, kind, lines)
      values (c.id, inv.number || '-' || n, r.to_plan, inv.period_start, inv.period_end, d, c.currency, current_date + 5, 'plan_change', jsonb_build_array(line))
      returning id into v_inv;
  elsif d < 0 then
    update companies set credit_balance = credit_balance - d where id = c.id;
  end if;

  update companies set plan_id = r.to_plan where id = c.id;
  update plan_changes set status = 'applied', from_plan = c.plan_id, amount = d, currency = c.currency, invoice_id = v_inv,
    applied_at = now(), effective_on = current_date where id = r.id returning * into r;
  insert into audit_log (actor, actor_kind, action, target, details)
    values (auth.uid(), case when auth.uid() is null then 'system' else 'admin' end, 'plan_change_applied', c.id::text,
            jsonb_build_object('from', r.from_plan, 'to', r.to_plan, 'amount', d, 'currency', c.currency));
  perform notify_plan(r, 'plan_applied', 'good', false);
  return r;
end $$;
revoke all on function apply_plan_change(uuid) from public, anon, authenticated;

-- ---------- Actions du propriétaire ----------
create or replace function request_plan_change(p_plan text, p_timing text, p_note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare c companies; r plan_changes; q jsonb;
begin
  if not is_owner() then raise exception 'owner only'; end if;
  select * into c from companies where id = my_company();
  if c.status = 'suspended' then raise exception 'account_suspended'; end if;
  if p_timing not in ('now','next') or not exists (select 1 from plans where id = p_plan and active) or p_plan = c.plan_id then raise exception 'invalid_input'; end if;
  if exists (select 1 from plan_changes where company_id = c.id and status in ('pending','approved')) then raise exception 'plan_request_open'; end if;
  q := plan_change_quote(p_plan);
  if not (q->>'fits')::boolean then raise exception 'plan_too_small'; end if;
  insert into plan_changes (company_id, from_plan, to_plan, timing, note, requested_by)
    values (c.id, c.plan_id, p_plan, p_timing, nullif(left(trim(p_note), 500), ''), auth.uid()) returning * into r;
  perform notify_plan(r, 'p_plan_request', 'warn', true);
  return r.id;
end $$;
revoke all on function request_plan_change(text, text, text) from public, anon;
grant execute on function request_plan_change(text, text, text) to authenticated;

create or replace function cancel_plan_change(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r plan_changes;
begin
  if not is_owner() then raise exception 'owner only'; end if;
  update plan_changes set status = 'cancelled', decided_at = now()
    where id = p_id and company_id = my_company() and status in ('pending','approved') returning * into r;
  if not found then raise exception 'request_not_found'; end if;
  perform notify_plan(r, 'p_plan_cancelled', 'info', true);
end $$;
revoke all on function cancel_plan_change(uuid) from public, anon;
grant execute on function cancel_plan_change(uuid) to authenticated;

-- ---------- Décision de la plateforme ----------
create or replace function decide_plan_change(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r plan_changes;
begin
  if not is_platform_admin() then raise exception 'platform admin only'; end if;
  update plan_changes set decided_by = auth.uid(), decided_at = now(), admin_note = nullif(left(trim(p_note), 500), ''),
    status = case when p_approve then 'approved' else 'rejected' end,
    effective_on = case when p_approve and timing = 'next' then next_billing_date(company_id) end
    where id = p_id and status = 'pending' returning * into r;
  if not found then raise exception 'request_not_found'; end if;
  insert into audit_log (actor, actor_kind, action, target, details)
    values (auth.uid(), 'admin', case when p_approve then 'plan_change_approved' else 'plan_change_rejected' end, r.company_id::text,
            jsonb_build_object('from', r.from_plan, 'to', r.to_plan, 'timing', r.timing));
  if not p_approve then perform notify_plan(r, 'plan_rejected', 'bad', false);
  elsif r.timing = 'now' then perform apply_plan_change(r.id);
  else perform notify_plan(r, 'plan_scheduled', 'good', false);
  end if;
end $$;
revoke all on function decide_plan_change(uuid, boolean, text) from public, anon;
grant execute on function decide_plan_change(uuid, boolean, text) to authenticated;

-- Demandes programmées : appliquées chaque matin, 10 minutes avant la facturation (billing-run à 6 h 30 UTC)
create or replace function apply_due_plan_changes() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  for r in select id from plan_changes where status = 'approved' and effective_on <= current_date loop
    begin perform apply_plan_change(r.id); n := n + 1;
    exception when others then raise warning 'plan_change % : %', r.id, sqlerrm; end;
  end loop;
  return n;
end $$;
revoke all on function apply_due_plan_changes() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tufu-plan-changes', '20 6 * * *', 'select public.apply_due_plan_changes()');
  end if;
end $$;

-- ---------- Fonctions et limites de l'offre ----------
-- Pendant l'essai, toutes les fonctions sont ouvertes et les limites ne s'appliquent pas.
create or replace function my_plan() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'status', c.status, 'features', to_jsonb(p.features),
                            'vehicle_limit', p.vehicle_limit, 'user_limit', p.user_limit)
  from companies c join plans p on p.id = c.plan_id where c.id = my_company()
$$;
revoke all on function my_plan() from public, anon;
grant execute on function my_plan() to authenticated;

create or replace function has_feature(f text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select c.status = 'trial' or f = any(p.features) from companies c join plans p on p.id = c.plan_id where c.id = my_company()), false)
$$;
revoke all on function has_feature(text) from public, anon;
grant execute on function has_feature(text) to authenticated;

-- Bourse de fret : réservée aux offres qui l'incluent (chacun garde la vue sur ses propres annonces)
drop policy if exists "plan market read" on freight_posts;
create policy "plan market read" on freight_posts as restrictive for select
  using (company_id = my_company() or is_platform_admin() or has_feature('market'));
drop policy if exists "plan market insert" on freight_posts;
create policy "plan market insert" on freight_posts as restrictive for insert with check (is_platform_admin() or has_feature('market'));
drop policy if exists "plan market insert" on freight_deals;
create policy "plan market insert" on freight_deals as restrictive for insert with check (has_feature('market'));

create or replace function plan_room(p_company uuid, p_what text, p_except uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select c.status = 'trial' or case p_what
      when 'vehicles' then p.vehicle_limit is null or (select count(*) from vehicles v where v.company_id = c.id and v.id <> p_except) < p.vehicle_limit
      else p.user_limit is null or (select count(*) from profiles m where m.company_id = c.id and m.active and m.id <> p_except) < p.user_limit end
    from companies c join plans p on p.id = c.plan_id where c.id = p_company), true)
$$;
revoke all on function plan_room(uuid, text, uuid) from public, anon;
grant execute on function plan_room(uuid, text, uuid) to authenticated, service_role;

-- S'applique aux ajouts faits depuis l'application ; l'existant au-dessus de la limite n'est jamais supprimé.
create or replace function check_plan_limit() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated','service_role') then
    if tg_table_name = 'vehicles' then
      if not plan_room(new.company_id, 'vehicles', new.id) then raise exception 'plan_vehicle_limit'; end if;
    elsif new.active and (tg_op = 'INSERT' or not old.active) then
      if not exists (select 1 from profiles where id = new.id and active) and not plan_room(new.company_id, 'users', new.id) then raise exception 'plan_user_limit'; end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists plan_limit on vehicles;
create trigger plan_limit before insert on vehicles for each row execute function check_plan_limit();
drop trigger if exists plan_limit on profiles;
create trigger plan_limit before insert or update of active on profiles for each row execute function check_plan_limit();
