-- TUFU — documents photographiés par le chauffeur pour chaque mission
-- (bon de livraison, CMR, ticket gasoil, péage, dommages…), archivés par mission et visibles au bureau.
create table mission_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  mission_id uuid not null references missions(id) on delete cascade,
  driver_id uuid references drivers(id) on delete set null,
  kind text not null default 'other' check (kind in ('delivery_note','cmr','fuel','toll','damage','other')),
  path text not null,              -- fichier dans le bucket privé « mission-docs » : <société>/<mission>/<id>.jpg
  note text,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index on mission_documents (mission_id, created_at);
alter table mission_documents enable row level security;

-- Bureau (propriétaire, opérateur) : lecture et ajout pour sa société ; suppression réservée au propriétaire
create policy "office read docs" on mission_documents for select using (company_id = my_company() and is_office());
create policy "office add docs" on mission_documents for insert with check (company_id = my_company() and is_office());
create policy "owner delete docs" on mission_documents for delete using (company_id = my_company() and is_owner());
-- Chauffeur : uniquement ses missions
create policy "driver read docs" on mission_documents for select
  using (company_id = my_company() and exists (select 1 from missions m where m.id = mission_id and m.driver_id = my_driver_id()));
create policy "driver add docs" on mission_documents for insert
  with check (company_id = my_company() and driver_id = my_driver_id()
              and exists (select 1 from missions m where m.id = mission_id and m.driver_id = my_driver_id()));

-- Stockage privé des photos, rangé par société
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mission-docs', 'mission-docs', false, 8388608, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;
create policy "company read mission docs" on storage.objects for select
  using (bucket_id = 'mission-docs' and (storage.foldername(name))[1] = my_company()::text);
create policy "company upload mission docs" on storage.objects for insert
  with check (bucket_id = 'mission-docs' and (storage.foldername(name))[1] = my_company()::text);
create policy "owner delete mission docs" on storage.objects for delete
  using (bucket_id = 'mission-docs' and (storage.foldername(name))[1] = my_company()::text and is_owner());

alter table deletion_requests drop constraint if exists deletion_requests_table_name_check;
alter table deletion_requests add constraint deletion_requests_table_name_check
  check (table_name in ('clients','vehicles','drivers','subcontractors','missions','fuel_vouchers','invoices','transport_orders','freight_posts','mission_documents'));
