-- Données de TEST pour une société existante (à lancer dans SQL Editor).
-- Nécessite les migrations jusqu'à 0012 (motif d'annulation). Remplacez l'email si besoin. Toutes les lignes créées sont reconnaissables : clients et sous-traitants
-- avec la note « [TEST] », missions « T-… », factures « T-F-… ». Voir mock_data_cleanup.sql pour tout retirer.
do $$
declare
  co uuid := (select p.company_id from profiles p join auth.users u on u.id = p.id
              where u.email = 'contact.nsftrading@gmail.com' and p.role = 'owner' limit 1);
  v uuid[] := '{}'; d uuid[] := '{}'; c uuid[] := '{}'; s uuid[] := '{}'; m uuid[] := '{}';
  x uuid; i int;
  cities text[] := array['Casablanca','Tanger','Marrakech','Agadir','Fès','Oujda','Rabat','Laâyoune','Kénitra','El Jadida'];
  lat float8[] := array[33.5731,35.7595,31.6295,30.4278,34.0331,34.6814,34.0209,27.1253,34.2610,33.2316];
  lng float8[] := array[-7.5898,-5.8340,-7.9811,-9.5981,-5.0003,-1.9086,-6.8416,-13.1625,-6.5802,-8.5007];
  st mission_status[] := array['en_route','en_route','planned','planned','delivered','delivered','delivered','paused','en_route','delivered','planned','cancelled']::mission_status[];
  o int; t int;
begin
  if co is null then raise exception 'Aucune société propriétaire trouvée pour cet email'; end if;

  -- Tarifs de référence (seulement s'ils sont vides) pour que les estimations de prix fonctionnent
  update company_settings set
    city = coalesce(city, 'Casablanca'), fuel_price = coalesce(nullif(fuel_price, 0), 11.9), rate_truck = coalesce(nullif(rate_truck, 0), 7.5),
    rate_van = coalesce(nullif(rate_van, 0), 4.2), min_price = coalesce(nullif(min_price, 0), 800), toll_per_100km = coalesce(nullif(toll_per_100km, 0), 28),
    driver_allowance_day = coalesce(nullif(driver_allowance_day, 0), 250)
  where company_id = co;

  for i in 1..6 loop
    insert into clients (company_id, name, city, contact_name, phone, email, ice, payment_terms_days, reminder_channel, notes)
    values (co, (array['Cosumar SA','Lesieur Cristal','Centrale Danone','OCP Logistique','Marjane Holding','Sotrafer'])[i],
            (array['Casablanca','Casablanca','Fès','El Jadida','Rabat','Tanger'])[i],
            (array['Mme Alaoui','M. Bennis','Mme Tazi','M. Chraibi','Mme Fassi','M. Idrissi'])[i],
            '+2125220000' || lpad(i::text, 2, '0'), 'compta' || i || '@client-test.ma', '0015' || i || '2345000078',
            (array[30,60,30,45,60,30])[i], (array['email','both','email','whatsapp','email','both'])[i], '[TEST]')
    returning id into x; c := c || x;
  end loop;

  for i in 1..6 loop
    insert into vehicles (company_id, plate, model, kind, odometer_km, insurance_until, inspection_until, status, fuel_norm_l100)
    values (co, (array['48213-A-6','71590-B-1','77120-D-19','3321-H-48','90012-A-26','55102-H-1'])[i],
            (array['Volvo FH 460','Renault T 480','Mercedes Actros','DAF XF','Iveco S-Way','Mercedes Sprinter 516'])[i],
            (array['truck','truck','truck','truck','truck','van'])[i], 180000 + i * 37000,
            current_date + (array[120,4,200,60,300,15])[i], current_date + (array[9,210,-3,90,150,40])[i],
            (array['on_trip','on_trip','available','maintenance','on_trip','available'])[i], (array[32,33,31,34,30,11.5])[i])
    on conflict (company_id, plate) do update set model = excluded.model
    returning id into x; v := v || x;
  end loop;

  for i in 1..5 loop
    insert into drivers (company_id, full_name, phone, license_category, license_until, default_vehicle_id)
    values (co, (array['Youssef Amrani','Hamid Benali','Karim Ziani','Said El Idrissi','Rachid Tazi'])[i],
            '+2126610000' || lpad(i::text, 2, '0'), 'CE', current_date + (array[400,25,700,300,90])[i], v[i])
    returning id into x; d := d || x;
  end loop;

  for i in 1..2 loop
    insert into subcontractors (company_id, name, phone, ice)
    values (co, (array['Trans Atlas SARL [TEST]','Sahara Fret [TEST]'])[i], '+21260011223' || i, '00177889900007' || i)
    returning id into x; s := s || x;
  end loop;

  for i in 1..12 loop
    o := ((i - 1) % 10) + 1; t := ((i + 3) % 10) + 1;
    insert into missions (company_id, ref, client_id, origin, origin_lat, origin_lng, destination, dest_lat, dest_lng, cargo, quantity,
                          vehicle_id, driver_id, subcontractor_id, subcontract_amount, price, planned_at, started_at, delivered_at, status, cancel_reason)
    values (co, 'T-2026-' || lpad(i::text, 4, '0'), c[((i - 1) % 6) + 1], cities[o], lat[o], lng[o], cities[t], lat[t], lng[t],
            (array['Sucre en sacs','Huile alimentaire','Produits laitiers','Engrais','Palettes mixtes','Ciment'])[((i - 1) % 6) + 1],
            (18 + i) || ' t',
            case when i = 11 then null else v[((i - 1) % 5) + 1] end, case when i = 11 then null else d[((i - 1) % 5) + 1] end,
            case when i = 11 then s[1] end, case when i = 11 then 4800 end,
            3800 + i * 650, now() + make_interval(days => i - 6),
            case when st[i] in ('en_route','paused','delivered') then now() + make_interval(days => i - 6) end,
            case when st[i] = 'delivered' then now() + make_interval(days => i - 5) end, st[i],
            case when st[i] = 'cancelled' then 'Client a reporté la livraison (stock plein)' end)
    returning id into x; m := m || x;
  end loop;

  -- Positions en direct des 3 camions en route (+ un historique de trajet)
  for i in 1..3 loop
    insert into vehicle_positions (vehicle_id, company_id, driver_id, mission_id, lat, lng, speed_kmh, heading, recorded_at)
    values (v[(array[1,2,4])[i]], co, d[(array[1,2,4])[i]], m[(array[1,2,9])[i]],
            (array[34.10, 33.10, 31.20])[i], (array[-6.60, -7.40, -8.70])[i], (array[78, 64, 0])[i], 40, now() - make_interval(mins => i * 2))
    on conflict (vehicle_id) do update set lat = excluded.lat, lng = excluded.lng, recorded_at = excluded.recorded_at, mission_id = excluded.mission_id;
    for o in 1..8 loop
      insert into position_history (company_id, vehicle_id, mission_id, lat, lng, speed_kmh, recorded_at)
      values (co, v[(array[1,2,4])[i]], m[(array[1,2,9])[i]], (array[33.6, 33.6, 30.5])[i] + o * 0.06, (array[-7.5, -7.6, -9.4])[i] + o * 0.11, 70, now() - make_interval(mins => (9 - o) * 15));
    end loop;
  end loop;

  -- Bons de gasoil
  for i in 1..10 loop
    insert into fuel_vouchers (company_id, vehicle_id, driver_id, liters, price_per_liter, odometer_km, station, ref, filled_at)
    values (co, v[((i - 1) % 5) + 1], d[((i - 1) % 5) + 1], 300 + i * 18, 11.9, 180000 + i * 1100,
            (array['Afriquia Ain Sebaa','Total Bouskoura','Shell Tit Mellil','Winxo Had Soualem'])[((i - 1) % 4) + 1], 'BG-T' || (800 + i),
            now() - make_interval(days => i * 3));
  end loop;

  -- Factures (une en retard, des envoyées, une payée, un brouillon)
  for i in 1..6 loop
    insert into invoices (company_id, number, client_id, amount_ht, issued_at, due_at, status)
    values (co, 'T-F-2026-' || lpad(i::text, 4, '0'), c[i], 9800 + i * 2700, current_date - (40 - i * 5), current_date + (array[-12,-2,5,14,20,30])[i],
            (array['overdue','overdue','sent','paid','sent','draft'])[i]::invoice_status)
    returning id into x;
    if i <= 5 then insert into invoice_missions values (x, m[4 + i]) on conflict do nothing; end if;
  end loop;

  -- Sous-traitance
  insert into transport_orders (company_id, ref, subcontractor_id, mission_id, origin, destination, amount, status) values
    (co, 'T-OT-0001', s[1], m[11], 'Kénitra', 'Laâyoune', 4800, 'to_pay'),
    (co, 'T-OT-0002', s[2], null, 'Agadir', 'Casablanca', 3900, 'paid');

  -- Bourse de fret : une demande et une offre de votre société
  insert into freight_posts (company_id, company_name, type, origin, origin_lat, origin_lng, destination, dest_lat, dest_lng, ready_date, vehicle_kind, capacity, price, note) values
    (co, (select name from companies where id = co), 'request', 'Casablanca', 33.5731, -7.5898, 'Agadir', 30.4278, -9.5981, current_date + 2, 'truck', '22 t', 6500, '[TEST] Chargement le matin'),
    (co, (select name from companies where id = co), 'offer', 'Tanger', 35.7595, -5.8340, 'Rabat', 34.0209, -6.8416, current_date + 1, 'truck', '24 t', 3800, '[TEST] Retour à vide');
end $$;
