-- Retire les données de TEST créées par mock_data.sql (rien d'autre).
do $$
declare co uuid := (select p.company_id from profiles p join auth.users u on u.id = p.id where u.email = 'contact.nsftrading@gmail.com' and p.role = 'owner' limit 1);
begin
  delete from invoices where company_id = co and number like 'T-F-%';
  delete from client_orders where company_id = co and reference like 'TEST-PO-%';
  delete from transport_orders where company_id = co and ref like 'T-OT-%';
  delete from freight_posts where company_id = co and note like '[TEST]%';
  delete from position_history where company_id = co and mission_id in (select id from missions where company_id = co and ref like 'T-%');
  delete from vehicle_positions where company_id = co and mission_id in (select id from missions where company_id = co and ref like 'T-%');
  delete from fuel_vouchers where company_id = co and ref like 'BG-T%';
  delete from missions where company_id = co and ref like 'T-%';
  delete from drivers where company_id = co and phone like '+2126610000%';
  delete from vehicles where company_id = co and plate in ('48213-A-6','71590-B-1','77120-D-19','3321-H-48','90012-A-26','55102-H-1');
  delete from subcontractors where company_id = co and name like '%[TEST]';
  delete from clients where company_id = co and notes = '[TEST]';
end $$;
