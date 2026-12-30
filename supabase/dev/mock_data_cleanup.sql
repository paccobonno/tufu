-- Retire les données de TEST créées par mock_data.sql, mock_data_2.sql et mock_data_3.sql (rien d'autre).
do $$
declare co uuid := (select p.company_id from profiles p join auth.users u on u.id = p.id where u.email = 'contact.nsftrading@gmail.com' and p.role = 'owner' limit 1);
begin
  if co is null then raise exception 'Aucune société propriétaire trouvée pour cet email'; end if;
  -- Portail et bourse (mock_data_3.sql)
  delete from companies where name like '%[TEST]';   -- emporte leurs véhicules, missions, factures, annonces et propositions
  delete from platform_fees where company_id = co and counterpart like '%[TEST]';
  delete from payments where company_id = co and note like '[TEST]%';
  delete from platform_invoices where company_id = co and number like 'TEST-%';
  delete from support_tickets where company_id = co and subject like '[TEST]%';
  delete from feedback where company_id = co and comment like '[TEST]%';
  delete from deletion_requests where company_id = co and label like '[TEST]%';
  delete from leads where notes like '[TEST]%'; delete from incidents where title like '[TEST]%'; delete from announcements where title like '[TEST]%';
  delete from client_errors where release = 'test';
  delete from notifications where company_id = co and (params->>'ref' like 'T-%' or params->>'number' ~ '^(T-|TEST-)' or params->>'label' like '[TEST]%' or params->>'subject' like '[TEST]%' or params->>'title' like '[TEST]%'
    or params->>'driver' in (select full_name from drivers where company_id = co and phone like '+2126610000%') or params->>'plate' in ('48213-A-6','71590-B-1','77120-D-19','3321-H-48','90012-A-26','55102-H-1'));
  delete from invoices where company_id = co and number ~ '^T-(F|D|A)-';
  delete from client_orders where company_id = co and reference like 'TEST-PO-%';
  delete from transport_orders where company_id = co and ref like 'T-OT-%';
  delete from freight_posts where company_id = co and note like '[TEST]%';
  delete from position_history where company_id = co and mission_id in (select id from missions where company_id = co and ref like 'T-%');
  delete from vehicle_positions where company_id = co and mission_id in (select id from missions where company_id = co and ref like 'T-%');
  delete from fuel_stations s where s.company_id = co and s.address is null and s.phone is null and s.ice is null
    and exists (select 1 from fuel_vouchers f where f.company_id = co and f.ref like 'BG-T%' and lower(btrim(f.station)) = lower(btrim(s.name)))
    and not exists (select 1 from fuel_vouchers f where f.company_id = co and f.ref not like 'BG-T%' and (f.station_id = s.id or lower(btrim(f.station)) = lower(btrim(s.name))));
  delete from fuel_vouchers where company_id = co and ref like 'BG-T%';
  delete from missions where company_id = co and ref like 'T-%';
  delete from drivers where company_id = co and phone like '+2126610000%';
  delete from vehicles where company_id = co and plate in ('48213-A-6','71590-B-1','77120-D-19','3321-H-48','90012-A-26','55102-H-1');
  delete from subcontractors where company_id = co and name like '%[TEST]';
  delete from clients where company_id = co and notes = '[TEST]';
end $$;
