-- TUFU — ordres de transport des clients (dossiers).
-- La référence est celle donnée par le client (n° de commande, de dossier, de booking…) : elle permet de retrouver
-- tout ce qui s'y rattache. Un client peut avoir plusieurs ordres ; un ordre regroupe des missions et des factures.
create table client_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  reference text not null,
  label text,
  client_id uuid references clients(id) on delete set null,
  order_date date not null default current_date,
  status text not null default 'open' check (status in ('open','in_progress','done','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  unique (company_id, client_id, reference)
);
create index on client_orders (company_id, reference);
create index on client_orders (client_id);

alter table missions add column if not exists order_id uuid references client_orders(id) on delete set null;
alter table invoices add column if not exists order_id uuid references client_orders(id) on delete set null;
create index on missions (order_id);
create index on invoices (order_id);

alter table client_orders enable row level security;
create policy "office read" on client_orders for select using (company_id = my_company() and is_office());
create policy "office insert" on client_orders for insert with check (company_id = my_company() and is_office());
create policy "office update" on client_orders for update using (company_id = my_company() and is_office()) with check (company_id = my_company());
create policy "owner delete" on client_orders for delete using (company_id = my_company() and is_owner());

-- Le client d'une mission / facture rattachée suit celui de l'ordre s'il n'est pas renseigné
create or replace function fill_client_from_order() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.order_id is not null and new.client_id is null then
    select client_id into new.client_id from client_orders where id = new.order_id and company_id = new.company_id;
  end if;
  return new;
end $$;
create trigger missions_fill_client before insert or update of order_id on missions for each row execute function fill_client_from_order();
create trigger invoices_fill_client before insert or update of order_id on invoices for each row execute function fill_client_from_order();

alter table deletion_requests drop constraint if exists deletion_requests_table_name_check;
alter table deletion_requests add constraint deletion_requests_table_name_check
  check (table_name in ('clients','vehicles','drivers','subcontractors','missions','fuel_vouchers','invoices','transport_orders','freight_posts','mission_documents','client_orders'));
