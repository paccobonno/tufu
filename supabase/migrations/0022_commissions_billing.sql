-- 0022 : commission de la bourse facturée aux deux sociétés, moyens de paiement de l'abonnement.
-- À chaque proposition acceptée, le pourcentage (platform_settings.commission_pct) est dû par CHAQUE partie.
-- Il s'ajoute à la facture du mois si elle est encore modifiable, sinon à la prochaine facture d'abonnement.
-- Les propositions déjà acceptées avant cette migration ne sont pas facturées.

-- ---------- Commissions ----------
create table if not exists platform_fees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  deal_id uuid references freight_deals(id) on delete set null,
  side text not null check (side in ('publisher','responder')),   -- a publié l'annonce / a fait la proposition
  counterpart text not null default '',
  origin text not null default '', destination text not null default '',
  base numeric not null, pct numeric not null,
  amount numeric not null check (amount > 0), currency text not null,
  -- vide = pas encore facturée. Vérifiée en fin de transaction : la facture est créée juste après le rattachement.
  invoice_id uuid references platform_invoices(id) on delete set null deferrable initially deferred,
  waived_at timestamptz, waive_reason text,
  created_at timestamptz not null default now(),
  unique (deal_id, company_id)
);
create index if not exists platform_fees_company on platform_fees (company_id, created_at desc);
create index if not exists platform_fees_invoice on platform_fees (invoice_id);
alter table platform_fees enable row level security;
-- Lecture seulement : toute écriture passe par les fonctions ci-dessous
drop policy if exists "owner reads" on platform_fees;
create policy "owner reads" on platform_fees for select using (company_id = my_company() and is_owner());
drop policy if exists "admin reads" on platform_fees;
create policy "admin reads" on platform_fees for select using (is_platform_admin());

-- « commission » : facture à part, pour les commissions dans une autre devise que l'abonnement
alter table platform_invoices drop constraint if exists platform_invoices_kind_check;
alter table platform_invoices add constraint platform_invoices_kind_check check (kind in ('subscription','plan_change','commission'));

create or replace function fee_line(f platform_fees) returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object('kind', 'commission', 'fee', f.id, 'label', f.origin || ' → ' || f.destination, 'base', f.base, 'pct', f.pct, 'amount', f.amount)
$$;
revoke all on function fee_line(platform_fees) from public, anon, authenticated;

-- ---------- Paiements : virement, chèque et espèces en plus de la carte ----------
alter table payments drop constraint if exists payments_provider_check;
alter table payments add constraint payments_provider_check check (provider in ('cmi','stripe','transfer','cheque','cash'));
alter table payments add column if not exists card_brand text;
alter table payments add column if not exists card_last4 text;
alter table payments add column if not exists paid_on date;
alter table payments add column if not exists note text;
create unique index if not exists payments_one_declared on payments (platform_invoice_id)
  where status = 'pending' and provider in ('transfer','cheque','cash');

-- Une page de paiement ouverte fige le montant : 1 h pour CMI, 24 h pour Stripe, jusqu'à la décision pour un paiement déclaré.
create or replace function invoice_editable(i platform_invoices) returns boolean
language sql stable security definer set search_path = public as $$
  select i.id is not null and i.status in ('open','failed') and not exists (
    select 1 from payments p where p.platform_invoice_id = i.id and p.status = 'pending'
      and (p.provider in ('transfer','cheque','cash') or p.created_at > now() - case p.provider when 'stripe' then interval '24 hours' else interval '1 hour' end))
$$;
revoke all on function invoice_editable(platform_invoices) from public, anon, authenticated;

-- Un avoir est dans la devise de la société : il ne s'applique pas à une facture dans une autre devise
create or replace function apply_company_credit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_credit numeric; v_used numeric;
begin
  select credit_balance into v_credit from companies where id = new.company_id and currency = new.currency for update;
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

-- Nouvelle facture : elle reprend les commissions pas encore facturées (avant l'avoir : ordre alphabétique des déclencheurs)
create or replace function collect_fees() returns trigger
language plpgsql security definer set search_path = public as $$
declare f platform_fees;
begin
  if new.kind not in ('subscription','commission') or new.status <> 'open' then return new; end if;
  perform 1 from companies where id = new.company_id for update;
  for f in select * from platform_fees where company_id = new.company_id and currency = new.currency
             and invoice_id is null and waived_at is null order by created_at for update loop
    new.amount := new.amount + f.amount;
    new.lines := new.lines || jsonb_build_array(fee_line(f));
    update platform_fees set invoice_id = new.id where id = f.id;
  end loop;
  return new;
end $$;
revoke all on function collect_fees() from public, anon, authenticated;
drop trigger if exists platform_invoices_aa_fees on platform_invoices;
create trigger platform_invoices_aa_fees before insert on platform_invoices for each row execute function collect_fees();

-- Commissions dans une autre devise : une facture par devise, en même temps que l'abonnement
create or replace function bill_foreign_fees() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select distinct currency from platform_fees where company_id = new.company_id and invoice_id is null and waived_at is null and currency <> new.currency loop
    insert into platform_invoices (company_id, number, plan_id, period_start, period_end, amount, currency, due_at, kind)
      values (new.company_id, new.number || '-' || r.currency, new.plan_id, new.period_start, new.period_end, 0, r.currency, new.due_at, 'commission');
  end loop;
  return null;
end $$;
revoke all on function bill_foreign_fees() from public, anon, authenticated;
drop trigger if exists platform_invoices_foreign_fees on platform_invoices;
create trigger platform_invoices_foreign_fees after insert on platform_invoices for each row when (new.kind = 'subscription') execute function bill_foreign_fees();

-- Proposition acceptée : une commission pour chaque partie
create or replace function create_deal_fees() returns trigger
language plpgsql security definer set search_path = public as $$
declare p freight_posts; v_pct numeric; v_amount numeric; v_cur text; r record; f platform_fees; inv platform_invoices;
begin
  select * into p from freight_posts where id = new.post_id;
  select commission_pct into v_pct from platform_settings;
  v_amount := coalesce(new.commission, 0);
  if v_amount <= 0 or p.id is null then return null; end if;
  select currency into v_cur from companies where id = p.company_id;   -- le prix est dans la devise de l'annonce
  for r in select * from (values (p.company_id, 'publisher', new.from_company_name), (new.from_company_id, 'responder', p.company_name)) x(company, side, other) order by company loop
    perform 1 from companies where id = r.company for update;
    insert into platform_fees (company_id, deal_id, side, counterpart, origin, destination, base, pct, amount, currency)
      values (r.company, new.id, r.side, r.other, p.origin, p.destination, new.price, v_pct, v_amount, v_cur)
      on conflict (deal_id, company_id) do nothing returning * into f;
    if f.id is null then continue; end if;
    inv := current_platform_invoice(r.company);
    if inv.id is not null then
      select * into inv from platform_invoices where id = inv.id for update;
      if inv.currency = v_cur and invoice_editable(inv) then
        update platform_invoices set amount = amount + f.amount, lines = lines || jsonb_build_array(fee_line(f)) where id = inv.id;
        update platform_fees set invoice_id = inv.id where id = f.id;
      end if;
    end if;
    begin
      perform notify_company(r.company, '{owner}', 'fee_added', 'info',
        jsonb_build_object('from', p.origin, 'to', p.destination, 'amount', v_amount, 'currency', v_cur), '/subscription?tab=fees');
    exception when others then raise warning 'fee_added : %', sqlerrm; end;
  end loop;
  return null;
end $$;
revoke all on function create_deal_fees() from public, anon, authenticated;
drop trigger if exists freight_deals_fees on freight_deals;
create trigger freight_deals_fees after update of status on freight_deals for each row
  when (new.status = 'accepted' and old.status is distinct from 'accepted') execute function create_deal_fees();

-- Même fonction qu'avant, avec un verrou : deux acceptations simultanées ne peuvent plus créer deux commissions
create or replace function accept_deal(deal uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare d freight_deals; p freight_posts; sc uuid; cl uuid; created uuid;
begin
  select p2.* into p from freight_posts p2 join freight_deals d2 on d2.post_id = p2.id where d2.id = deal for update of p2;
  select * into d from freight_deals where id = deal and status = 'sent' for update;
  if d.id is null then raise exception 'deal_locked'; end if;
  if p.company_id is distinct from my_company() or not is_office() then raise exception 'not your post'; end if;
  if p.status <> 'open' then raise exception 'deal_locked'; end if;

  update freight_deals set status = 'accepted' where id = deal;
  update freight_deals set status = 'declined' where post_id = p.id and id <> deal and status = 'sent';
  update freight_posts set status = 'closed' where id = p.id;

  if p.type = 'request' then
    select id into sc from subcontractors where company_id = p.company_id and name = d.from_company_name limit 1;
    if sc is null then
      insert into subcontractors (company_id, name) values (p.company_id, d.from_company_name) returning id into sc;
    end if;
    insert into transport_orders (company_id, ref, subcontractor_id, origin, destination, amount)
      values (p.company_id, 'OT-' || to_char(now(), 'YYMMDDHH24MISS'), sc, p.origin, p.destination, d.price)
      returning id into created;
  else
    select id into cl from clients where company_id = p.company_id and name = d.from_company_name limit 1;
    if cl is null then
      insert into clients (company_id, name) values (p.company_id, d.from_company_name) returning id into cl;
    end if;
    insert into missions (company_id, ref, client_id, origin, origin_lat, origin_lng, destination, dest_lat, dest_lng, quantity, price, planned_at)
      values (p.company_id, 'M-' || to_char(now(), 'YYMMDDHH24MISS'), cl, p.origin, p.origin_lat, p.origin_lng,
              p.destination, p.dest_lat, p.dest_lng, p.capacity, d.price, p.ready_date)
      returning id into created;
  end if;
  return created;
end $$;
revoke all on function accept_deal(uuid) from public, anon;
grant execute on function accept_deal(uuid) to authenticated;

-- ---------- Moyens de paiement ----------
-- Choix de la société (modifiable par le propriétaire) ; coordonnées bancaires de TUFU (portail)
alter table companies add column if not exists pay_method text check (pay_method in ('card','transfer','cheque','cash'));
alter table companies add column if not exists autopay boolean not null default false;
alter table platform_settings add column if not exists bank jsonb not null default '{}';

-- Cartes enregistrées chez Stripe : TUFU ne garde que de quoi les reconnaître, jamais le numéro.
create table if not exists payment_methods (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  brand text not null default '', last4 text not null check (last4 ~ '^[0-9]{4}$'),
  exp_month integer not null check (exp_month between 1 and 12), exp_year integer not null,
  is_default boolean not null default false,
  status text not null default 'active' check (status in ('active','failed')),
  provider_id text not null unique,
  created_at timestamptz not null default now()
);
create unique index if not exists payment_methods_default on payment_methods (company_id) where is_default;
alter table payment_methods enable row level security;
drop policy if exists "owner reads" on payment_methods;
create policy "owner reads" on payment_methods for select using (company_id = my_company() and is_owner());
-- Identifiant client Stripe : aucune règle RLS, lu seulement par les fonctions serveur
create table if not exists billing_customers (company_id uuid primary key references companies(id) on delete cascade, stripe_customer_id text not null);
alter table billing_customers enable row level security;

-- Ce que contiendra la prochaine facture
create or replace function my_next_bill() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c companies; v_plan numeric; v_fees numeric; v_n integer;
begin
  if not is_owner() then raise exception 'owner only'; end if;
  select * into c from companies where id = my_company();
  -- changement d'offre déjà approuvé pour la prochaine facturation
  v_plan := plan_price(coalesce((select to_plan from plan_changes where company_id = c.id and status = 'approved'), c.plan_id), c.currency);
  select coalesce(sum(amount), 0), count(*) into v_fees, v_n from platform_fees
    where company_id = c.id and invoice_id is null and waived_at is null and currency = c.currency;
  return jsonb_build_object('date', next_billing_date(c.id), 'currency', c.currency, 'subscription', v_plan, 'fees', v_fees, 'count', v_n,
    'credit', least(c.credit_balance, v_plan + v_fees), 'total', greatest(v_plan + v_fees - c.credit_balance, 0));
end $$;
revoke all on function my_next_bill() from public, anon;
grant execute on function my_next_bill() to authenticated;

-- Le propriétaire signale un paiement par virement, chèque ou espèces ; TUFU le confirme à la réception.
create or replace function declare_payment(p_invoice uuid, p_method text, p_reference text default null, p_paid_on date default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare i platform_invoices; v_id uuid;
begin
  if not is_owner() then raise exception 'owner only'; end if;
  select * into i from platform_invoices where id = p_invoice and company_id = my_company() for update;
  if i.id is null or i.status not in ('open','failed') or p_method not in ('transfer','cheque','cash')
     or coalesce(p_paid_on, current_date) not between current_date - 90 and current_date + 1 then raise exception 'invalid_input'; end if;
  if exists (select 1 from payments where platform_invoice_id = i.id and status = 'pending' and provider in ('transfer','cheque','cash')) then raise exception 'payment_declared'; end if;
  insert into payments (company_id, purpose, platform_invoice_id, provider, amount, currency, provider_ref, paid_on)
    values (i.company_id, 'subscription', i.id, p_method, i.amount, i.currency, nullif(left(btrim(p_reference), 80), ''), coalesce(p_paid_on, current_date)) returning id into v_id;
  perform notify_platform(i.company_id, 'p_payment_declared', 'warn',
    jsonb_build_object('company', (select name from companies where id = i.company_id), 'number', i.number, 'amount', i.amount, 'currency', i.currency), '/admin/payments');
  return v_id;
end $$;
revoke all on function declare_payment(uuid, text, text, date) from public, anon;
grant execute on function declare_payment(uuid, text, text, date) to authenticated;

create or replace function cancel_declared_payment(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'owner only'; end if;
  delete from payments where id = p_id and company_id = my_company() and status = 'pending' and provider in ('transfer','cheque','cash');
  if not found then raise exception 'request_not_found'; end if;
end $$;
revoke all on function cancel_declared_payment(uuid) from public, anon;
grant execute on function cancel_declared_payment(uuid) to authenticated;

-- Mêmes effets que markPaid() des fonctions serveur
create or replace function settle_platform_invoice(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p payments;
begin
  update payments set status = 'paid', updated_at = now() where id = p_payment and status = 'pending' returning * into p;
  if not found then raise exception 'request_not_found'; end if;
  update platform_invoices set status = 'paid', paid_at = now() where id = p.platform_invoice_id;
  update companies set status = 'active' where id = p.company_id and status in ('trial','past_due','suspended');
  insert into audit_log (actor, actor_kind, action, target, details) values (auth.uid(), 'admin', 'payment_paid', p.company_id::text,
    jsonb_build_object('payment', p.id, 'provider', p.provider, 'amount', p.amount, 'currency', p.currency));
end $$;
revoke all on function settle_platform_invoice(uuid) from public, anon, authenticated;

create or replace function decide_declared_payment(p_id uuid, p_received boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'platform admin only'; end if;
  update payments set note = nullif(left(btrim(p_note), 300), '') where id = p_id and status = 'pending' and provider in ('transfer','cheque','cash');
  if not found then raise exception 'request_not_found'; end if;
  if p_received then perform settle_platform_invoice(p_id);
  else update payments set status = 'failed', updated_at = now() where id = p_id; end if;
end $$;
revoke all on function decide_declared_payment(uuid, boolean, text) from public, anon;
grant execute on function decide_declared_payment(uuid, boolean, text) to authenticated;

-- Paiement reçu sans avoir été signalé par la société
create or replace function admin_record_payment(p_invoice uuid, p_method text, p_reference text default null) returns void
language plpgsql security definer set search_path = public as $$
declare i platform_invoices; v_id uuid;
begin
  if not is_platform_admin() then raise exception 'platform admin only'; end if;
  select * into i from platform_invoices where id = p_invoice for update;
  if i.id is null or i.status not in ('open','failed') or p_method not in ('transfer','cheque','cash') then raise exception 'invalid_input'; end if;
  if exists (select 1 from payments where platform_invoice_id = i.id and status = 'pending' and provider in ('transfer','cheque','cash')) then raise exception 'payment_declared'; end if;
  insert into payments (company_id, purpose, platform_invoice_id, provider, amount, currency, provider_ref, paid_on)
    values (i.company_id, 'subscription', i.id, p_method, i.amount, i.currency, nullif(left(btrim(p_reference), 80), ''), current_date) returning id into v_id;
  perform settle_platform_invoice(v_id);
end $$;
revoke all on function admin_record_payment(uuid, text, text) from public, anon;
grant execute on function admin_record_payment(uuid, text, text) to authenticated;

-- Transport annulé, litige : la plateforme retire une commission (de la facture, ou en avoir si elle est déjà payée)
create or replace function admin_waive_fee(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare f platform_fees; i platform_invoices; v_cur text;
begin
  if not is_platform_admin() then raise exception 'platform admin only'; end if;
  select * into f from platform_fees where id = p_id and waived_at is null for update;
  if f.id is null then raise exception 'request_not_found'; end if;
  select currency into v_cur from companies where id = f.company_id for update;
  if f.invoice_id is not null then
    select * into i from platform_invoices where id = f.invoice_id for update;
    if invoice_editable(i) and i.amount >= f.amount then
      update platform_invoices set amount = amount - f.amount, status = case when amount - f.amount = 0 then 'paid' else status end,
        paid_at = case when amount - f.amount = 0 then now() else paid_at end,
        lines = lines || jsonb_build_array(fee_line(f) || jsonb_build_object('kind', 'waived', 'amount', -f.amount)) where id = i.id;
    elsif i.status = 'paid' and i.currency = v_cur then
      update companies set credit_balance = credit_balance + f.amount where id = f.company_id;
    else raise exception 'payment_declared';   -- paiement en cours : décider du paiement d'abord
    end if;
  end if;
  update platform_fees set waived_at = now(), waive_reason = nullif(left(btrim(p_reason), 300), '') where id = f.id;
  insert into audit_log (actor, actor_kind, action, target, details) values (auth.uid(), 'admin', 'fee_waived', f.company_id::text,
    jsonb_build_object('fee', f.id, 'amount', f.amount, 'currency', f.currency, 'reason', p_reason));
  perform notify_company(f.company_id, '{owner}', 'fee_waived', 'good',
    jsonb_build_object('from', f.origin, 'to', f.destination, 'amount', f.amount, 'currency', f.currency, 'reason', p_reason), '/subscription?tab=fees');
end $$;
revoke all on function admin_waive_fee(uuid, text) from public, anon;
grant execute on function admin_waive_fee(uuid, text) to authenticated;

-- Indicateurs : la commission réellement facturée aux deux parties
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
    'marketplace_commission', (select coalesce(sum(amount), 0) from platform_fees where waived_at is null),
    'commission_pct', (select commission_pct from platform_settings)
  ) into r;
  return r;
end $$;
