-- TUFU — schéma initial (Supabase / Postgres)
-- Multi-sociétés : chaque ligne appartient à une société (company_id) et la sécurité
-- au niveau des lignes (RLS) empêche une société de voir les données d'une autre.


-- ---------- Sociétés & utilisateurs ----------
create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- 3 accès : propriétaire (tout), opérateur (exploitation), chauffeur (app mobile)
create type user_role as enum ('owner','operator','driver');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  full_name text not null,
  email text,
  role user_role not null default 'operator',
  active boolean not null default true,
  locale text not null default 'fr' check (locale in ('fr','ar','en','es')),
  created_at timestamptz not null default now()
);

-- Société et rôle de l'utilisateur connecté (utilisés par toutes les règles RLS)
create or replace function my_company() returns uuid
language sql stable security definer set search_path = public as
$$ select company_id from profiles where id = auth.uid() and active $$;

create or replace function my_role() returns user_role
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;

create or replace function is_owner() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(my_role() = 'owner', false) $$;

create or replace function is_office() returns boolean   -- propriétaire ou opérateur
language sql stable security definer set search_path = public as
$$ select coalesce(my_role() in ('owner','operator'), false) $$;

-- ---------- Paramètres de l'entreprise (saisis par le propriétaire) ----------
create table company_settings (
  company_id uuid primary key references companies(id) on delete cascade,
  -- Entreprise
  legal_name text, legal_form text default 'SARL',
  activity text not null default 'mixte' check (activity in ('marchandise','personnel','touristique','mixte')),
  ice text, rc text, if_number text, patente text, cnss text,
  address text, city text, phone text, email text, logo_path text,
  -- Facturation
  vat_transport numeric not null default 14,      -- TVA transport au Maroc
  vat_other numeric not null default 20,
  invoice_prefix text not null default 'F-',
  invoice_next integer not null default 1,
  quote_prefix text not null default 'D-',
  quote_next integer not null default 1,
  payment_terms_days integer not null default 30,
  late_fee_pct numeric not null default 0,
  bank_name text, rib text, invoice_footer text,
  -- Tarifs clients
  rate_truck numeric not null default 0, rate_van numeric not null default 0,
  rate_minibus numeric not null default 0, rate_bus numeric not null default 0,
  min_price numeric not null default 0, waiting_per_hour numeric not null default 0,
  night_pct numeric not null default 0, weekend_pct numeric not null default 0,
  -- Gasoil & dépenses
  fuel_price numeric not null default 0,
  overconsumption_pct numeric not null default 12,
  adblue_price numeric not null default 0,
  toll_per_100km numeric not null default 0,
  driver_allowance_day numeric not null default 0,
  maintenance_per_km numeric not null default 0,
  tyres_per_km numeric not null default 0,
  -- Flotte & alertes
  alert_days integer not null default 30,
  -- Extensions
  addon_market boolean not null default true,
  addon_optim boolean not null default true,
  norm_truck numeric not null default 33, norm_van numeric not null default 11,
  norm_minibus numeric not null default 11.5, norm_bus numeric not null default 30,
  updated_at timestamptz not null default now()
);

create or replace function create_company_settings() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into company_settings (company_id, legal_name) values (new.id, new.name) on conflict do nothing;
  return new;
end $$;
create trigger companies_settings after insert on companies for each row execute function create_company_settings();

-- Numéro de facture suivant (préfixe + compteur), réservé au propriétaire
create or replace function next_invoice_number() returns text
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if not is_owner() then raise exception 'owner only'; end if;
  update company_settings set invoice_next = invoice_next + 1, updated_at = now()
    where company_id = my_company()
    returning invoice_prefix || lpad((invoice_next - 1)::text, 4, '0') into n;
  return n;
end $$;

-- ---------- Référentiels ----------
create table clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  name text not null,
  ice text,                      -- Identifiant Commun de l'Entreprise
  phone text, email text, address text,
  created_at timestamptz not null default now()
);

create table vehicles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  plate text not null,
  model text,
  kind text not null default 'truck' check (kind in ('truck','van','minibus','bus','car')),
  odometer_km integer not null default 0,
  insurance_until date,
  inspection_until date,
  status text not null default 'available' check (status in ('available','on_trip','maintenance')),
  fuel_norm_l100 numeric,        -- norme propre au véhicule (sinon celle des paramètres)
  created_at timestamptz not null default now(),
  unique (company_id, plate)
);

create table drivers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  user_id uuid unique references auth.users(id) on delete set null,   -- compte de l'app mobile
  full_name text not null,
  phone text,
  license_category text,
  license_until date,
  default_vehicle_id uuid references vehicles(id) on delete set null,
  created_at timestamptz not null default now()
);

create or replace function my_driver_id() returns uuid
language sql stable security definer set search_path = public as
$$ select id from drivers where user_id = auth.uid() $$;

create table subcontractors (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  name text not null, phone text, ice text,
  created_at timestamptz not null default now()
);

-- ---------- Missions ----------
create type mission_status as enum ('planned','en_route','paused','delivered','cancelled');

create table missions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  ref text not null,
  client_id uuid references clients(id) on delete set null,
  activity text not null default 'marchandise' check (activity in ('marchandise','personnel','touristique')),
  origin text not null, origin_lat double precision, origin_lng double precision,
  destination text not null, dest_lat double precision, dest_lng double precision,
  cargo text, quantity text,
  vehicle_id uuid references vehicles(id) on delete set null,
  driver_id uuid references drivers(id) on delete set null,
  subcontractor_id uuid references subcontractors(id) on delete set null,
  subcontract_amount numeric,
  price numeric not null default 0,
  planned_at timestamptz not null default now(),
  started_at timestamptz, delivered_at timestamptz,
  status mission_status not null default 'planned',
  signature_path text,           -- image de signature dans Storage (bucket "signatures")
  created_at timestamptz not null default now(),
  unique (company_id, ref)
);
create index on missions (company_id, status);
create index on missions (driver_id, status);

-- ---------- Suivi en direct (la fonctionnalité TUFU) ----------
-- Dernière position connue de chaque véhicule : une ligne par véhicule, mise à jour en continu.
create table vehicle_positions (
  vehicle_id uuid primary key references vehicles(id) on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  driver_id uuid references drivers(id) on delete set null,
  mission_id uuid references missions(id) on delete set null,
  lat double precision not null,
  lng double precision not null,
  speed_kmh real,
  heading real,
  accuracy_m real,
  recorded_at timestamptz not null default now()
);

-- Historique complet pour rejouer un trajet (à purger ou archiver après N jours)
create table position_history (
  id bigint generated always as identity primary key,
  company_id uuid not null references companies(id) on delete cascade,
  vehicle_id uuid not null references vehicles(id) on delete cascade,
  mission_id uuid references missions(id) on delete set null,
  lat double precision not null,
  lng double precision not null,
  speed_kmh real,
  recorded_at timestamptz not null default now()
);
create index on position_history (vehicle_id, recorded_at desc);
create index on position_history (mission_id, recorded_at);

-- ---------- Gasoil ----------
create table fuel_vouchers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  vehicle_id uuid not null references vehicles(id) on delete cascade,
  driver_id uuid references drivers(id) on delete set null,
  liters numeric not null,
  price_per_liter numeric not null,
  odometer_km integer,
  station text,
  ref text,                      -- n° du bon ou de la facture de la station
  filled_at timestamptz not null default now()
);

-- ---------- Facturation ----------
create type invoice_status as enum ('draft','sent','paid','overdue','cancelled');
create table invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  number text not null,
  kind text not null default 'invoice' check (kind in ('quote','invoice','credit_note')),
  client_id uuid references clients(id) on delete set null,
  amount_ht numeric not null default 0,
  vat_rate numeric not null default 14,
  amount_ttc numeric generated always as (round(amount_ht * (1 + vat_rate/100), 2)) stored,
  issued_at date not null default current_date,
  due_at date,
  status invoice_status not null default 'draft',
  last_reminder_at timestamptz,
  created_at timestamptz not null default now(),
  unique (company_id, number)
);
create table invoice_missions (
  invoice_id uuid references invoices(id) on delete cascade,
  mission_id uuid references missions(id) on delete cascade,
  primary key (invoice_id, mission_id)
);

-- ---------- Sous-traitance : ordres de transport ----------
create table transport_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  ref text not null,
  subcontractor_id uuid references subcontractors(id) on delete set null,
  mission_id uuid references missions(id) on delete set null,
  origin text not null, destination text not null,
  amount numeric not null default 0,
  status text not null default 'to_pay' check (status in ('to_pay','paid')),
  created_at timestamptz not null default now()
);

-- ---------- Demandes de suppression (opérateur -> propriétaire) ----------
create table deletion_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  table_name text not null check (table_name in ('clients','vehicles','drivers','subcontractors','missions','fuel_vouchers','invoices','transport_orders','freight_posts')),
  record_id uuid not null,
  label text not null,
  reason text,
  requested_by uuid not null default auth.uid() references auth.users(id),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index on deletion_requests (company_id, status);

-- Le propriétaire approuve : la ligne est supprimée et la demande marquée « approuvée »
create or replace function decide_deletion(req uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r deletion_requests;
begin
  if not is_owner() then raise exception 'owner only'; end if;
  select * into r from deletion_requests where id = req and company_id = my_company() and status = 'pending';
  if not found then raise exception 'request not found'; end if;
  if approve then
    -- table_name est contrôlé par la contrainte CHECK ci-dessus
    execute format('delete from %I where id = $1 and company_id = $2', r.table_name) using r.record_id, r.company_id;
  end if;
  update deletion_requests set status = case when approve then 'approved' else 'rejected' end,
    decided_by = auth.uid(), decided_at = now() where id = req;
end $$;

-- ---------- Bourse de fret (communauté TUFU, visible entre sociétés) ----------
create table freight_posts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  company_name text not null default '',
  type text not null check (type in ('request','offer')),   -- cherche transporteur / camion disponible
  origin text not null, origin_lat double precision, origin_lng double precision,
  destination text not null, dest_lat double precision, dest_lng double precision,
  ready_date date not null default current_date,
  vehicle_kind text not null default 'truck',
  capacity text, price numeric, note text,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);
create index on freight_posts (status, ready_date);

create table freight_deals (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references freight_posts(id) on delete cascade,
  from_company_id uuid not null references companies(id) on delete cascade default my_company(),
  from_company_name text not null default '',
  price numeric not null,
  message text,
  status text not null default 'sent' check (status in ('sent','accepted','declined')),
  created_at timestamptz not null default now()
);

-- Nom de la société recopié à l'écriture (la table companies reste privée)
create or replace function set_company_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'freight_posts' then
    new.company_name := coalesce((select legal_name from company_settings where company_id = new.company_id), (select name from companies where id = new.company_id));
  else
    new.from_company_name := coalesce((select legal_name from company_settings where company_id = new.from_company_id), (select name from companies where id = new.from_company_id));
  end if;
  return new;
end $$;
create trigger freight_posts_name before insert on freight_posts for each row execute function set_company_name();
create trigger freight_deals_name before insert on freight_deals for each row execute function set_company_name();

-- Accepter une proposition : clôture l'annonce, refuse les autres et crée
-- un ordre de transport (si on cherchait un transporteur) ou une mission (si on proposait un camion).
create or replace function accept_deal(deal uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare d freight_deals; p freight_posts; sc uuid; cl uuid; created uuid;
begin
  select * into d from freight_deals where id = deal and status = 'sent';
  if not found then raise exception 'deal not found'; end if;
  select * into p from freight_posts where id = d.post_id;
  if p.company_id <> my_company() or not is_office() then raise exception 'not your post'; end if;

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

-- ---------- RLS ----------
alter table companies enable row level security;
alter table company_settings enable row level security;
alter table profiles enable row level security;
alter table clients enable row level security;
alter table vehicles enable row level security;
alter table drivers enable row level security;
alter table subcontractors enable row level security;
alter table missions enable row level security;
alter table vehicle_positions enable row level security;
alter table position_history enable row level security;
alter table fuel_vouchers enable row level security;
alter table invoices enable row level security;
alter table invoice_missions enable row level security;
alter table transport_orders enable row level security;
alter table deletion_requests enable row level security;
alter table freight_posts enable row level security;
alter table freight_deals enable row level security;

create policy "office read" on deletion_requests for select using (company_id = my_company() and is_office());
create policy "office request" on deletion_requests for insert
  with check (company_id = my_company() and is_office() and requested_by = auth.uid() and status = 'pending');

-- Bourse : toute société TUFU (bureau) lit les annonces ouvertes ; chacun gère les siennes
create policy "community read" on freight_posts for select using (is_office() and (status = 'open' or company_id = my_company()));
create policy "own insert" on freight_posts for insert with check (company_id = my_company() and is_office());
create policy "own update" on freight_posts for update using (company_id = my_company() and is_office()) with check (company_id = my_company());
create policy "owner delete" on freight_posts for delete using (company_id = my_company() and is_owner());

create policy "parties read" on freight_deals for select using (
  from_company_id = my_company() or exists (select 1 from freight_posts p where p.id = post_id and p.company_id = my_company()));
create policy "propose" on freight_deals for insert with check (
  from_company_id = my_company() and is_office() and status = 'sent'
  and exists (select 1 from freight_posts p where p.id = post_id and p.status = 'open' and p.company_id <> my_company()));
create policy "post owner declines" on freight_deals for update using (
  exists (select 1 from freight_posts p where p.id = post_id and p.company_id = my_company()) and is_office());

create policy "own company" on companies for select using (id = my_company());
create policy "owner update" on companies for update using (id = my_company() and is_owner());

create policy "office read" on company_settings for select using (company_id = my_company() and is_office());
create policy "owner update" on company_settings for update using (company_id = my_company() and is_owner())
  with check (company_id = my_company());

create policy "same company read" on profiles for select using (company_id = my_company());
create policy "owner manage" on profiles for all using (company_id = my_company() and is_owner())
  with check (company_id = my_company());

-- Propriétaire et opérateur : lire, ajouter, modifier. Supprimer : propriétaire uniquement
-- (l'opérateur passe par une demande de suppression, voir deletion_requests).
do $$
declare t text;
begin
  foreach t in array array['clients','vehicles','drivers','subcontractors','missions','fuel_vouchers','invoices','transport_orders'] loop
    execute format($f$create policy "office read" on %I for select using (company_id = my_company() and is_office())$f$, t);
    execute format($f$create policy "office insert" on %I for insert with check (company_id = my_company() and is_office())$f$, t);
    execute format($f$create policy "office update" on %I for update using (company_id = my_company() and is_office()) with check (company_id = my_company())$f$, t);
    execute format($f$create policy "owner delete" on %I for delete using (company_id = my_company() and is_owner())$f$, t);
  end loop;
end $$;

create policy "office manage" on invoice_missions for all
  using (exists (select 1 from invoices i where i.id = invoice_id and i.company_id = my_company() and is_office()));

-- Le chauffeur voit ses missions, son véhicule et sa fiche ; il ne modifie que l'avancement de ses missions
create policy "driver read missions" on missions for select using (driver_id = my_driver_id());
create policy "driver update missions" on missions for update
  using (driver_id = my_driver_id()) with check (driver_id = my_driver_id());
create policy "driver read self" on drivers for select using (id = my_driver_id());
create policy "driver read vehicles" on vehicles for select using (company_id = my_company());
create policy "driver add fuel" on fuel_vouchers for insert with check (company_id = my_company() and driver_id = my_driver_id());

-- Positions : le bureau lit tout ; un chauffeur n'écrit que pour lui-même
create policy "office read" on vehicle_positions for select using (company_id = my_company());
create policy "driver upsert" on vehicle_positions for insert
  with check (company_id = my_company() and driver_id = my_driver_id());
create policy "driver update" on vehicle_positions for update
  using (company_id = my_company() and driver_id = my_driver_id())
  with check (company_id = my_company() and driver_id = my_driver_id());
create policy "office read" on position_history for select using (company_id = my_company());
create policy "driver insert" on position_history for insert with check (company_id = my_company() and my_role() = 'driver');

-- Un chauffeur ne peut changer que le statut, les horodatages et la signature
create or replace function guard_driver_mission_update() returns trigger
language plpgsql as $$
begin
  if my_role() = 'driver' then
    if (new.price, new.client_id, new.vehicle_id, new.driver_id, new.origin, new.destination, new.ref)
       is distinct from (old.price, old.client_id, old.vehicle_id, old.driver_id, old.origin, old.destination, old.ref) then
      raise exception 'drivers may only update mission progress';
    end if;
  end if;
  if new.status = 'en_route' and old.started_at is null then new.started_at := now(); end if;
  if new.status = 'delivered' and new.delivered_at is null then new.delivered_at := now(); end if;
  return new;
end $$;
create trigger missions_guard before update on missions for each row execute function guard_driver_mission_update();

-- Garder le statut du véhicule cohérent avec ses missions
create or replace function sync_vehicle_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.vehicle_id is not null then
    update vehicles set status = case
      when new.status in ('en_route','paused') then 'on_trip'
      when status = 'maintenance' then 'maintenance'
      else 'available' end
    where id = new.vehicle_id;
  end if;
  return new;
end $$;
create trigger missions_vehicle_status after insert or update of status on missions
  for each row execute function sync_vehicle_status();

-- ---------- Temps réel ----------
alter publication supabase_realtime add table vehicle_positions;
alter publication supabase_realtime add table missions;

-- ---------- Stockage des signatures ----------
insert into storage.buckets (id, name, public) values ('signatures','signatures', false)
  on conflict (id) do nothing;
create policy "company signatures" on storage.objects for all
  using (bucket_id = 'signatures' and (storage.foldername(name))[1] = my_company()::text)
  with check (bucket_id = 'signatures' and (storage.foldername(name))[1] = my_company()::text);
