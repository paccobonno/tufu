-- Bons de gasoil émis par la société : liste des stations (coordonnées, prix au litre), numéro automatique,
-- signature du responsable et cachet numérique. Un bon émis est une ligne de fuel_vouchers comme les autres :
-- il compte dans les dépenses, les rapports et la consommation.

-- ---------- Stations ----------
create table if not exists fuel_stations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  name text not null check (btrim(name) <> ''),
  address text, city text, phone text, ice text,
  price_per_liter numeric check (price_per_liter is null or price_per_liter > 0),   -- vide : prix des Paramètres
  created_at timestamptz not null default now()
);
create unique index if not exists fuel_stations_name_key on fuel_stations (company_id, lower(btrim(name)));
alter table fuel_stations enable row level security;
drop policy if exists "office read" on fuel_stations;
drop policy if exists "office insert" on fuel_stations;
drop policy if exists "office update" on fuel_stations;
drop policy if exists "owner delete" on fuel_stations;
create policy "office read" on fuel_stations for select using (company_id = my_company() and is_office());
create policy "office insert" on fuel_stations for insert with check (company_id = my_company() and is_office());
create policy "office update" on fuel_stations for update using (company_id = my_company() and is_office()) with check (company_id = my_company());
create policy "owner delete" on fuel_stations for delete using (company_id = my_company() and is_owner());

-- Les stations déjà écrites sur les bons sont reprises, avec leur dernier prix
insert into fuel_stations (company_id, name, price_per_liter)
select distinct on (company_id, lower(btrim(station))) company_id, btrim(station), nullif(greatest(price_per_liter, 0), 0)
from fuel_vouchers where btrim(coalesce(station, '')) <> ''
order by company_id, lower(btrim(station)), filled_at desc
on conflict do nothing;

alter table deletion_requests drop constraint if exists deletion_requests_table_name_check;
alter table deletion_requests add constraint deletion_requests_table_name_check
  check (table_name in ('clients','vehicles','drivers','subcontractors','missions','fuel_vouchers','fuel_stations','invoices','transport_orders','freight_posts','mission_documents','client_orders'));

-- ---------- Réglages : compteur, signature, cachet ----------
alter table company_settings add column if not exists voucher_next integer not null default 1;
alter table company_settings add column if not exists stamp_path text;
alter table company_settings add column if not exists signature_path text;
alter table company_settings add column if not exists manager_name text;
alter table company_settings add column if not exists operator_can_sign boolean not null default true;

-- ---------- Bons ----------
alter table fuel_vouchers add column if not exists issued boolean not null default false;      -- émis par la société (sinon : bon reçu de la station)
alter table fuel_vouchers add column if not exists station_id uuid references fuel_stations(id) on delete set null;
alter table fuel_vouchers add column if not exists with_signature boolean not null default false;
alter table fuel_vouchers add column if not exists with_stamp boolean not null default false;
alter table fuel_vouchers add column if not exists issued_by text;                               -- nom de la personne, gardé tel qu'imprimé
create index if not exists fuel_vouchers_station_idx on fuel_vouchers (station_id);

create or replace function fuel_voucher_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if tg_op = 'UPDATE' then
    -- Un bon émis garde son numéro et sa nature : il est peut-être déjà imprimé
    new.issued := old.issued;
    if old.issued then new.ref := old.ref; new.issued_by := old.issued_by; end if;
  end if;
  if not new.issued then new.with_signature := false; new.with_stamp := false; new.issued_by := null; end if;
  if new.station_id is not null and (tg_op = 'INSERT' or new.station_id is distinct from old.station_id) then
    select name into new.station from fuel_stations where id = new.station_id and company_id = new.company_id;
    if not found then raise exception 'invalid_input'; end if;
  end if;
  if not new.issued then return new; end if;
  if new.liters <= 0 or new.price_per_liter <= 0 then raise exception 'invalid_input'; end if;
  if auth.uid() is not null and not is_office() then raise exception 'invalid_input'; end if;   -- jamais un chauffeur
  -- Signature et cachet : propriétaire, ou opérateur si le propriétaire l'autorise
  if auth.uid() is not null and not is_owner()
     and not exists (select 1 from company_settings where company_id = new.company_id and operator_can_sign) then
    if tg_op = 'INSERT' then new.with_signature := false; new.with_stamp := false;
    else new.with_signature := new.with_signature and old.with_signature; new.with_stamp := new.with_stamp and old.with_stamp; end if;
  end if;
  if tg_op = 'INSERT' then
    -- Numéro pris sur un compteur verrouillé : ni doublon, ni numéro réutilisé après une suppression
    update company_settings set voucher_next = voucher_next + 1 where company_id = new.company_id returning voucher_next - 1 into n;
    new.ref := 'BG-' || to_char(new.filled_at, 'YYYY') || '-' || lpad(coalesce(n, 1)::text, greatest(4, length(coalesce(n, 1)::text)), '0');
    select full_name into new.issued_by from profiles where id = auth.uid();
  end if;
  return new;
end $$;
revoke all on function fuel_voucher_rules() from public, anon, authenticated;
drop trigger if exists fuel_voucher_rules on fuel_vouchers;
create trigger fuel_voucher_rules before insert or update on fuel_vouchers for each row execute function fuel_voucher_rules();

-- ---------- Images de la signature et du cachet : espace privé, jamais lisible par un chauffeur ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-stamps', 'company-stamps', false, 1048576, array['image/png'])
on conflict (id) do nothing;
drop policy if exists "signers read stamps" on storage.objects;
drop policy if exists "owner upload stamps" on storage.objects;
drop policy if exists "owner delete stamps" on storage.objects;
create policy "signers read stamps" on storage.objects for select
  using (bucket_id = 'company-stamps' and (storage.foldername(name))[1] = my_company()::text
    and (is_owner() or (is_office() and exists (select 1 from company_settings s where s.company_id = my_company() and s.operator_can_sign))));
create policy "owner upload stamps" on storage.objects for insert
  with check (bucket_id = 'company-stamps' and (storage.foldername(name))[1] = my_company()::text and is_owner());
create policy "owner delete stamps" on storage.objects for delete
  using (bucket_id = 'company-stamps' and (storage.foldername(name))[1] = my_company()::text and is_owner());
