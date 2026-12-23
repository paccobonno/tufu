-- Données de démonstration TUFU (à lancer une fois, après la migration).
-- 1) Créez d'abord les comptes dans Supabase > Authentication > Users :
--    le compte du propriétaire et un compte par chauffeur.
-- 2) Remplacez les UUID ADMIN_USER_ID et DRIVER1_USER_ID ci-dessous par ceux des comptes créés.

do $$
declare
  co uuid := gen_random_uuid();
  admin_user uuid := 'ADMIN_USER_ID';      -- ← à remplacer
  driver1_user uuid := 'DRIVER1_USER_ID';  -- ← à remplacer
  v1 uuid; v2 uuid; v3 uuid; d1 uuid; d2 uuid; c1 uuid; c2 uuid;
begin
  insert into companies (id, name) values (co, 'Transport Démo SARL');
  -- Valeurs d'exemple : le propriétaire les remplace dans Paramètres
  update company_settings set city = 'Casablanca', invoice_prefix = 'F-2026-', quote_prefix = 'D-2026-',
    rate_truck = 7.5, rate_van = 4.2, rate_minibus = 5, rate_bus = 9, min_price = 800, waiting_per_hour = 120,
    night_pct = 20, weekend_pct = 15, fuel_price = 11.9, adblue_price = 6.5, toll_per_100km = 28,
    driver_allowance_day = 250, maintenance_per_km = 0.45, tyres_per_km = 0.18
  where company_id = co;
  insert into profiles (id, company_id, full_name, role) values (admin_user, co, 'Propriétaire', 'owner');
  insert into profiles (id, company_id, full_name, role) values (driver1_user, co, 'Youssef El Amrani', 'driver');

  insert into vehicles (company_id, plate, model, kind, odometer_km, insurance_until, inspection_until, fuel_norm_l100)
    values (co, '48213-A-6', 'Volvo FH 460', 'truck', 412380, current_date + 120, current_date + 9, null) returning id into v1;
  insert into vehicles (company_id, plate, model, kind, odometer_km, insurance_until, inspection_until, fuel_norm_l100)
    values (co, '71590-B-1', 'Renault T 480', 'truck', 288910, current_date + 4, current_date + 210, 33) returning id into v2;
  insert into vehicles (company_id, plate, model, kind, odometer_km, insurance_until, inspection_until, fuel_norm_l100)
    values (co, '55102-H-1', 'Mercedes Sprinter 516', 'minibus', 98760, current_date + 190, current_date + 22, 11.5) returning id into v3;

  insert into drivers (company_id, user_id, full_name, phone, license_category, default_vehicle_id)
    values (co, driver1_user, 'Youssef El Amrani', '06 00 00 00 01', 'CE', v1) returning id into d1;
  insert into drivers (company_id, full_name, phone, license_category, default_vehicle_id)
    values (co, 'Hamza Bennani', '06 00 00 00 02', 'CE', v2) returning id into d2;

  insert into clients (company_id, name) values (co, 'Client Agro (démo)') returning id into c1;
  insert into clients (company_id, name) values (co, 'Client Ciment (démo)') returning id into c2;

  insert into missions (company_id, ref, client_id, origin, origin_lat, origin_lng, destination, dest_lat, dest_lng, cargo, quantity, vehicle_id, driver_id, price)
    values (co, 'M-2026-0001', c1, 'Casablanca', 33.5731, -7.5898, 'Tanger', 35.7595, -5.8340, 'Agrumes', '24 t', v1, d1, 6800);
  insert into missions (company_id, ref, client_id, origin, origin_lat, origin_lng, destination, dest_lat, dest_lng, cargo, quantity, vehicle_id, driver_id, price)
    values (co, 'M-2026-0002', c2, 'Fès', 34.0331, -5.0003, 'Oujda', 34.6814, -1.9086, 'Ciment', '28 t', v2, d2, 5200);

  insert into fuel_vouchers (company_id, vehicle_id, driver_id, liters, price_per_liter, odometer_km) values
    (co, v1, d1, 400, 11.9, 410500), (co, v1, d1, 612, 11.9, 412380);

  insert into invoices (company_id, number, client_id, amount_ht, due_at, status) values
    (co, 'F-2026-0001', c1, 18400, current_date - 6, 'overdue'),
    (co, 'F-2026-0002', c2, 12600, current_date + 12, 'sent');
end $$;
