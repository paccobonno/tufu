-- 0015 : quantité chiffrée + unité, agrément de transport et vignette, logo société, factures réservées au propriétaire.

-- Quantité : un nombre et une unité (l'ancien texte « quantity » reste rempli pour l'historique et l'app chauffeur).
alter table missions add column if not exists quantity_value numeric check (quantity_value is null or quantity_value >= 0);
alter table missions add column if not exists quantity_unit text check (quantity_unit in ('t','kg','box','piece','container'));
update missions set
  quantity_value = nullif(replace(substring(regexp_replace(quantity, '([0-9])\s+([0-9])', '\1\2', 'g') from '^\s*([0-9]+(?:[.,][0-9]+)?)'), ',', '.'), '')::numeric,
  quantity_unit = case
    when quantity ~* '\mkg\M' then 'kg'
    when quantity ~* '\m(t|tonnes?)\M' then 't'
    when quantity ~* '\m(box|cartons?|colis)\M' then 'box'
    when quantity ~* '\m(pi[eè]ces?|pcs?)\M' then 'piece'
    when quantity ~* '\m(containers?|conteneurs?|tc)\M' then 'container'
  end
where quantity is not null and quantity_value is null;

create or replace function missions_quantity_text() returns trigger language plpgsql as $$
begin
  if new.quantity_value is not null then
    new.quantity := trim((case when new.quantity_value = trunc(new.quantity_value) then trunc(new.quantity_value)::text
                               else rtrim(new.quantity_value::text, '0') end) || ' ' || coalesce(case new.quantity_unit
      when 't' then 'T' when 'kg' then 'KG' when 'box' then 'Box' when 'piece' then 'Pièce' when 'container' then 'Container' end, ''));
  end if;
  return new;
end $$;
drop trigger if exists missions_quantity_text on missions;
create trigger missions_quantity_text before insert or update of quantity_value, quantity_unit on missions
  for each row execute function missions_quantity_text();

-- Papiers du véhicule : agrément de transport et vignette (alertes comme l'assurance et la visite technique).
alter table vehicles add column if not exists agrement_until date;
alter table vehicles add column if not exists vignette_until date;

-- Logo de la société (imprimé sur les factures), dans un espace de stockage privé par société.
alter table company_settings add column if not exists logo_path text;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-logos', 'company-logos', false, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;
drop policy if exists "company read logo" on storage.objects;
drop policy if exists "owner upload logo" on storage.objects;
drop policy if exists "owner update logo" on storage.objects;
drop policy if exists "owner delete logo" on storage.objects;
create policy "company read logo" on storage.objects for select
  using (bucket_id = 'company-logos' and (storage.foldername(name))[1] = my_company()::text);
create policy "owner upload logo" on storage.objects for insert
  with check (bucket_id = 'company-logos' and (storage.foldername(name))[1] = my_company()::text and is_owner());
create policy "owner update logo" on storage.objects for update
  using (bucket_id = 'company-logos' and (storage.foldername(name))[1] = my_company()::text and is_owner());
create policy "owner delete logo" on storage.objects for delete
  using (bucket_id = 'company-logos' and (storage.foldername(name))[1] = my_company()::text and is_owner());

-- Factures : visibles uniquement par le propriétaire (l'opérateur ne les voit plus du tout).
drop policy if exists "office read" on invoices;
drop policy if exists "owner read" on invoices;
create policy "owner read" on invoices for select using (company_id = my_company() and is_owner());
drop policy if exists "office read" on invoice_missions;
