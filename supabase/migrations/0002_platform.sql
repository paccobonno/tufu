-- TUFU — portail plateforme : sociétés clientes, offres, abonnements, paiements (CMI, Stripe),
-- support, annonces, journal d'audit, tâches Claude Code, commission de la bourse.

-- ---------- Administrateurs de la plateforme ----------
create table platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create or replace function is_platform_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from platform_admins where user_id = auth.uid()) $$;

-- ---------- Offres ----------
create table plans (
  id text primary key,
  name text not null,
  price_mad numeric not null, price_eur numeric not null, price_usd numeric not null,
  vehicle_limit integer,          -- null = illimité
  user_limit integer,
  features text[] not null default '{}',
  active boolean not null default true,
  sort integer not null default 0
);
insert into plans values
  ('starter', 'Starter', 490, 49, 55, 5, 3, '{live,fleet,fuel,billing}', true, 1),
  ('pro', 'Pro', 1490, 149, 165, 25, 15, '{live,fleet,fuel,billing,market,optim}', true, 2),
  ('enterprise', 'Entreprise', 4900, 490, 540, null, null, '{live,fleet,fuel,billing,market,optim,api,sla}', true, 3);

-- ---------- Sociétés : pays, devise, statut d'abonnement ----------
alter table companies
  add column country text not null default 'MA',
  add column currency text not null default 'MAD' check (currency in ('MAD','EUR','USD')),
  add column gateway text not null default 'cmi' check (gateway in ('cmi','stripe')),
  add column plan_id text not null default 'starter' references plans(id),
  add column status text not null default 'trial' check (status in ('trial','active','past_due','suspended')),
  add column trial_ends_at date default (current_date + 14);

-- Une société suspendue perd l'accès à l'exploitation (le propriétaire peut toujours payer)
create or replace function is_office() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select p.role in ('owner','operator') and c.status <> 'suspended'
                    from profiles p join companies c on c.id = p.company_id
                    where p.id = auth.uid() and p.active), false) $$;

-- Les membres d'une société suspendue n'ont plus de société (donc plus aucune donnée),
-- sauf le propriétaire, qui garde l'accès à ses factures d'abonnement pour payer.
create or replace function my_company() returns uuid
language sql stable security definer set search_path = public as
$$ select p.company_id from profiles p join companies c on c.id = p.company_id
   where p.id = auth.uid() and p.active and (c.status <> 'suspended' or p.role = 'owner') $$;

drop policy "driver read vehicles" on vehicles;
create policy "driver read vehicles" on vehicles for select using (company_id = my_company() and my_role() = 'driver');

-- ---------- Factures d'abonnement et paiements ----------
create table platform_invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text not null unique,
  plan_id text not null references plans(id),
  period_start date not null, period_end date not null,
  amount numeric not null, currency text not null,
  status text not null default 'open' check (status in ('open','paid','failed','void')),
  due_at date not null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (company_id, period_start)
);

-- Lien de paiement public pour les factures des sociétés (payées par leurs propres clients)
alter table invoices add column pay_token uuid not null default gen_random_uuid() unique;

create table payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  purpose text not null check (purpose in ('subscription','invoice')),
  platform_invoice_id uuid references platform_invoices(id) on delete set null,
  invoice_id uuid references invoices(id) on delete set null,
  provider text not null check (provider in ('cmi','stripe')),
  amount numeric not null, currency text not null,
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded')),
  provider_ref text,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on payments (company_id, created_at desc);

-- Identifiants marchands d'une société pour encaisser SES factures.
-- Aucune règle RLS : seules les fonctions serveur (clé service) y accèdent.
create table payment_accounts (
  company_id uuid primary key references companies(id) on delete cascade,
  provider text not null check (provider in ('cmi','stripe')),
  mode text not null default 'test' check (mode in ('test','live')),
  cmi_client_id text, cmi_store_key text, cmi_gateway_url text,
  stripe_secret_key text, stripe_webhook_secret text,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create or replace function my_payment_account() returns table (provider text, mode text, enabled boolean, configured boolean)
language sql stable security definer set search_path = public as $$
  select provider, mode, enabled,
         (cmi_client_id is not null and cmi_store_key is not null) or stripe_secret_key is not null
  from payment_accounts where company_id = my_company() and is_owner()
$$;

-- ---------- Commission de la bourse ----------
create table platform_settings (
  id boolean primary key default true check (id),
  commission_pct numeric not null default 3,
  grace_days integer not null default 7,          -- impayé -> past_due
  suspend_after_days integer not null default 30  -- impayé -> suspended
);
insert into platform_settings default values;

alter table freight_deals add column commission numeric;
create or replace function set_deal_commission() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'accepted' and old.status is distinct from 'accepted' then
    new.commission := round(new.price * (select commission_pct from platform_settings) / 100, 2);
  end if;
  return new;
end $$;
create trigger freight_deals_commission before update on freight_deals for each row execute function set_deal_commission();

-- ---------- Support, annonces ----------
create table support_tickets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  subject text not null,
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  status text not null default 'open' check (status in ('open','pending','closed')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create table ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references support_tickets(id) on delete cascade,
  author uuid not null default auth.uid() references auth.users(id),
  is_staff boolean not null default false,
  body text not null,
  created_at timestamptz not null default now()
);
create table announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null, body text not null,
  audience text not null default 'all' check (audience in ('all','MA','intl')),
  created_at timestamptz not null default now()
);

-- ---------- Journal d'audit et tâches Claude Code ----------
create table audit_log (
  id bigint generated always as identity primary key,
  actor uuid references auth.users(id),
  actor_kind text not null default 'admin' check (actor_kind in ('admin','agent','system')),
  action text not null,
  target text,
  details jsonb,
  created_at timestamptz not null default now()
);
create table dev_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null, details text,
  github_issue_url text,
  status text not null default 'queued' check (status in ('queued','pr','done','failed')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
-- Actions préparées par l'agent, en attente de la confirmation de l'administrateur
create table agent_proposals (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  payload jsonb not null,
  summary text not null,
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- ---------- Fonctions du portail (réservées aux administrateurs) ----------
create or replace function platform_metrics() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not is_platform_admin() then raise exception 'platform admin only'; end if;
  select jsonb_build_object(
    'tenants', (select count(*) from companies),
    'active', (select count(*) from companies where status = 'active'),
    'trial', (select count(*) from companies where status = 'trial'),
    'past_due', (select count(*) from companies where status = 'past_due'),
    'suspended', (select count(*) from companies where status = 'suspended'),
    'vehicles', (select count(*) from vehicles),
    'mrr', (select coalesce(jsonb_object_agg(currency, total), '{}') from (
        select c.currency, sum(case c.currency when 'MAD' then p.price_mad when 'EUR' then p.price_eur else p.price_usd end) total
        from companies c join plans p on p.id = c.plan_id where c.status in ('active','past_due') group by c.currency) m),
    'failed_payments', (select count(*) from payments where status = 'failed' and created_at > now() - interval '30 days'),
    'open_tickets', (select count(*) from support_tickets where status <> 'closed'),
    'marketplace_gmv', (select coalesce(sum(price), 0) from freight_deals where status = 'accepted'),
    'marketplace_commission', (select coalesce(sum(commission), 0) from freight_deals where status = 'accepted'),
    'commission_pct', (select commission_pct from platform_settings)
  ) into r;
  return r;
end $$;

create or replace function admin_tenants() returns table (
  id uuid, name text, country text, currency text, gateway text, plan_id text, status text,
  trial_ends_at date, vehicles bigint, users bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'platform admin only'; end if;
  return query
    select c.id, coalesce(s.legal_name, c.name), c.country, c.currency, c.gateway, c.plan_id, c.status, c.trial_ends_at,
           (select count(*) from vehicles v where v.company_id = c.id),
           (select count(*) from profiles p where p.company_id = c.id and p.active),
           c.created_at
    from companies c left join company_settings s on s.company_id = c.id
    order by c.created_at desc;
end $$;

-- Modifier une société (statut, offre, essai, passerelle) et l'inscrire au journal
create or replace function admin_update_tenant(tenant uuid, patch jsonb, actor_kind text default 'admin') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'platform admin only'; end if;
  update companies set
    status = coalesce(patch->>'status', status),
    plan_id = coalesce(patch->>'plan_id', plan_id),
    gateway = coalesce(patch->>'gateway', gateway),
    currency = coalesce(patch->>'currency', currency),
    country = coalesce(patch->>'country', country),
    trial_ends_at = case when patch ? 'extend_trial_days'
      then greatest(coalesce(trial_ends_at, current_date), current_date) + (patch->>'extend_trial_days')::int
      else trial_ends_at end
  where id = tenant;
  insert into audit_log (actor, actor_kind, action, target, details)
    values (auth.uid(), actor_kind, 'update_tenant', tenant::text, patch);
end $$;

-- ---------- RLS ----------
alter table platform_admins enable row level security;
alter table plans enable row level security;
alter table platform_invoices enable row level security;
alter table payments enable row level security;
alter table payment_accounts enable row level security;
alter table platform_settings enable row level security;
alter table support_tickets enable row level security;
alter table ticket_messages enable row level security;
alter table announcements enable row level security;
alter table audit_log enable row level security;
alter table dev_tasks enable row level security;
alter table agent_proposals enable row level security;

create policy "self" on platform_admins for select using (user_id = auth.uid());

create policy "everyone reads" on plans for select using (auth.uid() is not null);
create policy "admin writes" on plans for all using (is_platform_admin()) with check (is_platform_admin());

create policy "admin companies" on companies for select using (is_platform_admin());

create policy "owner reads" on platform_invoices for select using (company_id = my_company() and is_owner());
create policy "admin" on platform_invoices for all using (is_platform_admin()) with check (is_platform_admin());

create policy "owner reads" on payments for select using (company_id = my_company() and is_owner());
create policy "admin reads" on payments for select using (is_platform_admin());

create policy "everyone reads" on platform_settings for select using (auth.uid() is not null);
create policy "admin writes" on platform_settings for update using (is_platform_admin());

create policy "office" on support_tickets for select using (company_id = my_company() and is_office());
create policy "office opens" on support_tickets for insert with check (company_id = my_company() and is_office());
create policy "admin" on support_tickets for all using (is_platform_admin()) with check (is_platform_admin());
create policy "parties read" on ticket_messages for select using (
  is_platform_admin() or exists (select 1 from support_tickets t where t.id = ticket_id and t.company_id = my_company() and is_office()));
create policy "parties write" on ticket_messages for insert with check (
  (is_platform_admin() and is_staff) or
  (not is_staff and exists (select 1 from support_tickets t where t.id = ticket_id and t.company_id = my_company() and is_office())));

create policy "everyone reads" on announcements for select using (auth.uid() is not null);
create policy "admin writes" on announcements for all using (is_platform_admin()) with check (is_platform_admin());

create policy "admin" on audit_log for select using (is_platform_admin());
create policy "admin writes" on audit_log for insert with check (is_platform_admin() and actor_kind = 'admin');
create policy "admin" on dev_tasks for all using (is_platform_admin()) with check (is_platform_admin());
create policy "admin" on agent_proposals for all using (is_platform_admin()) with check (is_platform_admin());
create policy "admin reads deals" on freight_deals for select using (is_platform_admin());
create policy "admin moderates" on freight_posts for all using (is_platform_admin()) with check (is_platform_admin());

alter publication supabase_realtime add table support_tickets;
alter publication supabase_realtime add table ticket_messages;
