-- 0014 : l'opérateur voit les factures mais ne les crée, ne les modifie ni ne demande leur suppression (propriétaire seul).
drop policy if exists "office insert" on invoices;
drop policy if exists "office update" on invoices;
create policy "owner insert" on invoices for insert with check (company_id = my_company() and is_owner());
create policy "owner update" on invoices for update using (company_id = my_company() and is_owner()) with check (company_id = my_company());

drop policy if exists "office manage" on invoice_missions;
create policy "office read" on invoice_missions for select
  using (exists (select 1 from invoices i where i.id = invoice_id and i.company_id = my_company() and is_office()));
create policy "owner manage" on invoice_missions for all
  using (exists (select 1 from invoices i where i.id = invoice_id and i.company_id = my_company() and is_owner()))
  with check (exists (select 1 from invoices i where i.id = invoice_id and i.company_id = my_company() and is_owner()));

-- Pas de demande de suppression de facture par l'opérateur.
drop policy if exists "operator no invoice deletion request" on deletion_requests;
create policy "operator no invoice deletion request" on deletion_requests as restrictive for insert
  with check (table_name <> 'invoices' or is_owner());
