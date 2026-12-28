-- Données de TEST, volume et cas limites : 12 mois d'activité, papiers, impayés, bourse, support et portail.
-- À lancer APRÈS mock_data.sql et mock_data_2.sql (migrations jusqu'à 0025). Relançable : il remplace ses propres lignes.
-- Reconnaissable : missions « T-AAAA-1… », factures « T-F-… », ordres « TEST-PO-… », bons « BG-T… », factures plateforme « TEST-… »,
-- tout le reste porte « [TEST] ». mock_data_cleanup.sql retire l'ensemble.
-- Sans effet réel : notifications, emails et commissions automatiques coupés pendant l'ajout ; clients de test sans relance automatique ;
-- aucune facture TUFU impayée sur la vraie société (sinon elle serait suspendue).
do $$
declare
  co uuid := (select p.company_id from profiles p join auth.users u on u.id = p.id
              where u.email = 'contact.nsftrading@gmail.com' and p.role = 'owner' limit 1);
  me uuid; op uuid; my_name text; trg text;
  v uuid[]; d uuid[]; c uuid[]; s uuid[]; tn uuid[] := '{}'; r record; x uuid; y uuid; z uuid;
  city text[] := array['Casablanca','Port Tanger Med','Marrakech','Agadir','Fès','Oujda','Rabat','Laâyoune','Kénitra','El Jadida','Meknès','Béni Mellal','Nador','Aéroport Casablanca Mohammed V'];
  lat float8[] := array[33.5731,35.885,31.6295,30.4278,34.0331,34.6814,34.0209,27.1253,34.2610,33.2316,33.8935,32.3373,35.1681,33.3675];
  lng float8[] := array[-7.5898,-5.505,-7.9811,-9.5981,-5.0003,-1.9086,-6.8416,-13.1625,-6.5802,-8.5007,-5.5473,-6.3498,-2.9335,-7.5898];
  cargo text[] := array['Sucre en sacs','Huile alimentaire','Produits laitiers','Engrais','Palettes mixtes','Ciment','Tomates et primeurs','Carrelage','Oranges à l''export','Bobines d''acier','Textile','Médicaments sous température dirigée'];
  units text[] := array['t','t','t','t','piece','t','box','piece','box','t','container','box'];
  qty int[] := array[24,22,18,25,33,26,1400,28,1600,23,1,420];
  norm numeric[] := array[32,33,31,34,30,11.5];
  over numeric[] := array[1.02,1.19,0.98,1.05,1.01,1.03];   -- 71590-B-1 consomme trop : l'alerte doit apparaître
  k int; n int := 0; nv int := 0; nb int := 0; cl int; a int; b int; b2 int; t int; cur date; days int;
  km numeric; k2 numeric; price numeric; odo numeric; acc numeric; st mission_status; ts timestamptz; te timestamptz; u numeric; amt numeric; due date; pm text;
begin
  if co is null then raise exception 'Aucune société propriétaire trouvée pour cet email'; end if;
  if not exists (select 1 from client_orders where company_id = co and reference = 'TEST-PO-2026-4521') then raise exception 'Lancez d''abord mock_data.sql puis mock_data_2.sql'; end if;
  perform setseed(0.42);
  select id into me from profiles where company_id = co and role = 'owner' order by created_at limit 1;
  select id into op from profiles where company_id = co and role = 'operator' order by created_at limit 1;
  op := coalesce(op, me);
  select coalesce(cs.legal_name, k1.name) into my_name from companies k1 left join company_settings cs on cs.company_id = k1.id where k1.id = co;

  -- ---------- Rien ne part pendant l'ajout ----------
  foreach trg in array array['missions:zz_notify','invoices:zz_notify','deletion_requests:zz_notify','support_tickets:zz_notify','ticket_messages:zz_notify','ticket_messages:reopen',
    'feedback:feedback_low_score','freight_deals:zz_notify','freight_deals:freight_deals_fees','companies:zz_notify','companies:companies_welcome','payments:zz_notify','payments:payments_events',
    'platform_invoices:zz_notify','platform_invoices:platform_invoices_credit','platform_invoices:platform_invoices_aa_fees','platform_invoices:platform_invoices_foreign_fees',
    'leads:zz_notify','incidents:zz_notify','announcements:zz_notify'] loop
    execute format('alter table %I disable trigger %I', split_part(trg, ':', 1), split_part(trg, ':', 2));
  end loop;

  -- ---------- Remise à zéro de ce script ----------
  delete from invoices where company_id = co and number ~ '^T-(F|D|A)-\d{4}-1\d{3}$';
  delete from client_orders where company_id = co and reference ~ '^TEST-PO-\d{4}-6\d{3}$';
  delete from transport_orders where company_id = co and ref like 'T-OT-1%';
  delete from missions where company_id = co and ref ~ '^T-\d{4}-1\d{3}$';
  delete from fuel_vouchers where company_id = co and ref like 'BG-T1%';
  delete from freight_posts where company_id = co and note like '[TEST]%' and note <> '[TEST] Chargement le matin' and note <> '[TEST] Retour à vide';
  delete from platform_fees where company_id = co and counterpart like '%[TEST]';
  delete from payments where company_id = co and note like '[TEST]%';
  delete from platform_invoices where company_id = co and number like 'TEST-%';
  delete from companies where name like '%[TEST]';
  delete from support_tickets where company_id = co and subject like '[TEST]%';
  delete from feedback where company_id = co and comment like '[TEST]%';
  delete from deletion_requests where company_id = co and label like '[TEST]%';
  delete from leads where notes like '[TEST]%'; delete from incidents where title like '[TEST]%'; delete from announcements where title like '[TEST]%';
  delete from client_errors where release = 'test';
  delete from clients where company_id = co and notes = '[TEST]' and ice like '0029%';
  delete from subcontractors where company_id = co and name like '%[TEST]' and ice like '0029%';
  delete from drivers where company_id = co and phone in ('+212661000006','+212661000007');

  -- ---------- Clients : noms longs, arabes, sans email… Aucun message automatique vers un client de test ----------
  insert into clients (company_id, name, city, address, contact_name, phone, email, ice, payment_terms_days, reminder_channel, reminders_enabled, language, notes, created_at)
  select co, q.name, q.town, q.addr, q.who, '+2125220010' || lpad(q.i::text, 2, '0'), q.mail, '0029' || lpad(q.i::text, 2, '0') || '345000078', q.terms, 'email', false, q.lang, '[TEST]', now() - interval '370 days'
  from (values (1,'Atlas Primeurs','Agadir','Zone industrielle Tassila, lot 42','Mme Ouazzani','achats@example.com',30,'fr'),
               (2,'Rif Céramique','Tétouan','Route de Martil, km 3','M. El Khattabi','compta@example.com',60,'fr'),
               (3,'Coopérative Agricole des Producteurs d''Agrumes et de Primeurs du Souss-Massa','Taroudant','Douar Ouled Berhil, route nationale 10, 83000 Taroudant','M. Ait Baha','cooperative.agrumes.primeurs.souss@example.com',90,'fr'),
               (4,'Aciers du Détroit','Tanger',null,null,null,45,'fr'),
               (5,'شركة الأطلس للنسيج','Fès','الحي الصناعي سيدي إبراهيم','السيد بنجلون','atlas.textile@example.com',30,'ar'),
               (6,'Pharma Sud Distribution','Marrakech','Quartier industriel Sidi Ghanem, n° 118','Dr Lahlou','pharma@example.com',15,'en')) as q(i, name, town, addr, who, mail, terms, lang);
  update clients set reminders_enabled = false, email = replace(email, '@client-test.ma', '@example.com') where company_id = co and notes = '[TEST]';
  select array_agg(id order by ord) into c from (
    select id, coalesce(array_position(array['Cosumar SA','Lesieur Cristal','Centrale Danone','OCP Logistique','Marjane Holding','Sotrafer'], name), 6 + substr(ice, 5, 2)::int) ord
    from clients where company_id = co and notes = '[TEST]') q;

  -- ---------- Flotte, chauffeurs et sous-traitants : papiers valables, bientôt expirés, expirés, manquants ----------
  select array_agg(id order by array_position(array['48213-A-6','71590-B-1','77120-D-19','3321-H-48','90012-A-26','55102-H-1'], plate)) into v
    from vehicles where company_id = co and plate in ('48213-A-6','71590-B-1','77120-D-19','3321-H-48','90012-A-26','55102-H-1');
  if coalesce(array_length(v, 1), 0) <> 6 or array_length(c, 1) <> 12 then raise exception 'Véhicules ou clients de test manquants : relancez mock_data.sql'; end if;
  for k in 1..6 loop
    update vehicles set agrement_until = current_date + (array[300,22,-8,180,null,75])[k], vignette_until = current_date + (array[34,34,34,-20,34,400])[k],
      odometer_km = (array[412380,356900,298450,187240,143600,98760])[k] where id = v[k];
  end loop;
  insert into drivers (company_id, full_name, phone, license_category, license_until, default_vehicle_id) values
    (co, 'Abdelilah Benabderrahmane El Ouazzani', '+212661000006', 'C', current_date - 11, v[6]), (co, 'عبد الرحيم الصقلي', '+212661000007', 'CE', null, null);
  update drivers set
    cin = (array['BK100001','AB200002','J300003','EE400004','BE500005','K600006',null])[right(phone, 1)::int],
    cin_until = current_date + (array[1400,900,18,2100,-30,600,null])[right(phone, 1)::int],
    medical_until = current_date + (array[210,-4,95,12,330,150,null])[right(phone, 1)::int],
    pro_card_number = (array['CP-10441','CP-10442','CP-10443','CP-10444',null,'CP-10446',null])[right(phone, 1)::int],
    pro_card_until = current_date + (array[540,320,27,-15,null,800,null])[right(phone, 1)::int]
  where company_id = co and phone like '+21266100000_';
  select array_agg(id order by phone) into d from drivers where company_id = co and phone between '+212661000001' and '+212661000006' and phone like '+21266100000_';
  if coalesce(array_length(d, 1), 0) <> 6 then raise exception 'Chauffeurs de test manquants : relancez mock_data.sql'; end if;
  insert into subcontractors (company_id, name, phone, ice, if_number) values
    (co, 'Oriental Express [TEST]', '+212600112241', '002901000000011', '3310451'), (co, 'Froid Logistique du Nord et Messagerie Réunies [TEST]', '+212600112242', '002902000000022', '14520988');
  update subcontractors set if_number = coalesce(if_number, '2240' || right(ice, 3)) where company_id = co and name like '%[TEST]';
  select array_agg(id order by name) into s from subcontractors where company_id = co and name like '%[TEST]';

  -- ---------- 12 mois de missions et de gasoil ----------
  for k in 1..6 loop
    cur := current_date - 364 + k; odo := 0; acc := 0;
    while cur < current_date loop
      if extract(dow from cur) = 0 then cur := cur + 1; continue; end if;
      cl := 1 + floor(random() * 12)::int; a := 1 + ((cl * 5 + floor(random() * 3)::int) % 14); b := null; km := null;
      for t in 1..(case when k = 6 then 5 else 1 end) loop       -- le fourgon prend les trajets courts
        b2 := 1 + ((a + floor(random() * 13)::int) % 14);
        k2 := 1.28 * 2 * 6371 * asin(sqrt(power(sin(radians(lat[b2] - lat[a]) / 2), 2) + cos(radians(lat[a])) * cos(radians(lat[b2])) * power(sin(radians(lng[b2] - lng[a]) / 2), 2)));
        if km is null or k2 < km then km := k2; b := b2; end if;
      end loop;
      -- Prix : davantage l'été (primeurs) et en fin d'année
      price := round(greatest(case when k = 6 then 700 else 1500 end, km * (case when k = 6 then 5 else 10 end) * (0.92 + random() * 0.25) * (case when extract(month from cur) in (6,7,11,12) then 1.08 else 1 end))::numeric / 50) * 50;
      n := n + 1; st := case when random() < 0.045 then 'cancelled' else 'delivered' end;
      ts := cur + time '06:30' + make_interval(mins => floor(random() * 300)::int, days => case when random() < 0.13 then 1 else 0 end);
      te := ts + make_interval(mins => (km + 90 + random() * 120)::int);
      insert into missions (company_id, ref, client_id, origin, origin_lat, origin_lng, destination, dest_lat, dest_lng, cargo, quantity_value, quantity_unit,
                            vehicle_id, driver_id, price, planned_at, started_at, delivered_at, status, cancel_reason, exit_controls, seal_number, notes, created_at)
      values (co, 'T-' || to_char(cur, 'YYYY') || '-' || (1000 + n), c[cl], city[a], lat[a], lng[a], city[b], lat[b], lng[b], cargo[cl],
              case when units[cl] = 'container' then 1 + floor(random() * 2) else greatest(1, round((qty[cl] * (0.75 + random() * 0.3))::numeric, case when units[cl] = 't' then 1 else 0 end)) end, units[cl],
              v[k], d[k], price, cur + time '07:00', case when st = 'delivered' then ts end, case when st = 'delivered' then least(te, now()) end, st,
              case when st = 'cancelled' then (array['Client a reporté la livraison','Marchandise non prête au quai','Panne du véhicule','Bloqué au contrôle douanier : document manquant sur la déclaration d''exportation'])[1 + floor(random() * 4)::int] end,
              case when b = 2 or a = 2 then '{sealed,scanner,customs_convoy}'::text[] when random() < 0.12 then '{weighing}'::text[] else '{}'::text[] end,
              case when b = 2 or a = 2 then 'SC-' || (70000 + n) end,
              case when random() < 0.06 then 'Appeler le magasinier 30 minutes avant l''arrivée. Bon de livraison signé et cacheté obligatoire.' end, cur - 1 + time '16:20');
      if st = 'delivered' then
        acc := acc + km * (case when k = 6 then 1.6 else 1.45 end);     -- retours à vide compris
        if acc >= 1000 then
          nv := nv + 1; odo := odo + acc;
          insert into fuel_vouchers (company_id, vehicle_id, driver_id, liters, price_per_liter, odometer_km, station, ref, filled_at)
          values (co, v[k], d[k], round((acc * norm[k] / 100 * over[k] * (0.97 + random() * 0.06))::numeric, 1), round((11.2 + 0.9 * (cur - current_date + 364) / 364.0 + random() * 0.3)::numeric, 2), odo::int,
                  (array['Afriquia Ain Sebaa','Total Bouskoura','Shell Tit Mellil','Winxo Had Soualem','Petrom Benslimane'])[1 + floor(random() * 5)::int], 'BG-T' || (1000 + nv), least(te, now()));
          acc := 0;
        end if;
      end if;
      days := greatest(1, ceil(km / 600)::int);
      cur := cur + days + 1 + floor(random() * 3)::int;
    end loop;
    -- Le compteur des bons finit au kilométrage actuel du véhicule
    update fuel_vouchers f set odometer_km = f.odometer_km + (select ve.odometer_km from vehicles ve where ve.id = v[k]) - odo::int where vehicle_id = v[k] and ref like 'BG-T1%';
  end loop;
  update fuel_vouchers f set odometer_km = ve.odometer_km - 350 * greatest(1, current_date - f.filled_at::date) from vehicles ve where ve.id = f.vehicle_id and f.company_id = co and f.ref ~ '^BG-T8\d\d$';

  -- Missions confiées à des sous-traitants
  for t in 1..32 loop
    cur := current_date - 4 - t * 11; cl := 1 + (t * 7) % 12; a := 1 + (t * 3) % 14; b := 1 + (t * 3 + 4) % 14; n := n + 1; price := 2600 + ((t * 137) % 60) * 100; amt := round(price * (0.72 + (t % 4) * 0.05));
    insert into missions (company_id, ref, client_id, origin, origin_lat, origin_lng, destination, dest_lat, dest_lng, cargo, quantity_value, quantity_unit, subcontractor_id, subcontract_amount, price, planned_at, started_at, delivered_at, status, created_at)
    values (co, 'T-' || to_char(cur, 'YYYY') || '-' || (1000 + n), c[cl], city[a], lat[a], lng[a], city[b], lat[b], lng[b], cargo[cl], qty[cl], units[cl], s[1 + t % 4], amt, price, cur + time '08:00', cur + time '08:40', cur + time '19:10', 'delivered', cur - 1 + time '10:00') returning id into x;
    insert into transport_orders (company_id, ref, subcontractor_id, mission_id, origin, destination, amount, status, created_at)
    values (co, 'T-OT-' || (1000 + t), s[1 + t % 4], x, city[a], city[b], amt, case when t <= 5 or t = 11 then 'to_pay' else 'paid' end, cur + time '09:00');
  end loop;

  -- À venir : aujourd'hui et les jours suivants, dont une sans véhicule ni chauffeur
  for t in 1..9 loop
    n := n + 1; cl := 1 + (t * 5) % 12; a := 1 + (t * 4) % 14; b := 1 + (t * 4 + 5) % 14; k := 1 + (t % 6);
    insert into missions (company_id, ref, client_id, origin, origin_lat, origin_lng, destination, dest_lat, dest_lng, cargo, quantity_value, quantity_unit, vehicle_id, driver_id, price, planned_at, status)
    values (co, 'T-' || to_char(now(), 'YYYY') || '-' || (1000 + n), c[cl], city[a], lat[a], lng[a], city[b], lat[b], lng[b], cargo[cl], qty[cl], units[cl], case when t <> 6 then v[k] end, case when t <> 6 then d[k] end,
            3000 + t * 450, date_trunc('day', now()) + make_interval(days => 1 + t / 2, hours => 7 + t), 'planned');
  end loop;
  -- Les missions « en route » des premiers scripts redeviennent actuelles, avec une position récente
  update missions set planned_at = now() - interval '6 hours', started_at = now() - interval '5 hours' where company_id = co and ref in ('T-2026-0001','T-2026-0002','T-2026-0008','T-2026-0009') and status in ('en_route','paused');
  update vehicle_positions p set recorded_at = now() - interval '1 minute' from missions m where m.id = p.mission_id and m.company_id = co and m.ref like 'T-2026-000%' and m.status in ('en_route','paused');

  -- ---------- Ordres de transport : 3 missions chacun ----------
  t := 0;
  for r in select q.client_id, q.mo, (array_agg(q.id order by q.planned_at))[1:3] ids, max(q.planned_at)::date last from (
             select id, client_id, planned_at, date_trunc('month', planned_at) mo from missions where company_id = co and ref ~ '^T-\d{4}-1\d{3}$' and status = 'delivered' and vehicle_id is not null) q
           group by 1, 2 having count(*) >= 4 order by q.mo, q.client_id loop
    t := t + 1; exit when t > 60; if t % 2 = 0 and r.mo < date_trunc('month', now()) then continue; end if;
    select sum(m.price) into price from missions m where id = any (r.ids);
    insert into client_orders (company_id, reference, label, client_id, order_date, status, price, notes, created_at)
    values (co, 'TEST-PO-' || to_char(r.mo, 'YYYY') || '-' || (6000 + t), (array['Campagne régulière','Réassort magasins','Export conteneurs','Tournée hebdomadaire Nord et Oriental, quais 3 à 7'])[1 + t % 4], r.client_id, r.mo::date,
            case when r.mo < date_trunc('month', now()) then 'done' else 'in_progress' end, price, case when t % 5 = 0 then 'Rendez-vous de quai obligatoire' end, r.mo) returning id into x;
    update missions set order_id = x where id = any (r.ids);
  end loop;

  -- ---------- Factures : une par ordre et une par client et par mois, missions détaillées ----------
  for r in select m.client_id, m.order_id, date_trunc('month', m.planned_at) mo, array_agg(m.id) ids, sum(m.price) ht, max(k1.payment_terms_days) terms
           from missions m join clients k1 on k1.id = m.client_id
           where m.company_id = co and m.ref ~ '^T-\d{4}-1\d{3}$' and m.status = 'delivered' and m.planned_at < date_trunc('month', now()) group by 1, 2, 3 order by 3, 1, 2 loop
    nb := nb + 1; cur := (r.mo + interval '1 month')::date - 1 - (nb % 6); due := cur + coalesce(r.terms, 30); u := random();
    pm := (array['transfer','transfer','cheque','bill','cash','transfer','cheque'])[1 + nb % 7];
    insert into invoices (company_id, number, client_id, order_id, amount_ht, issued_at, due_at, status, payment_method, created_at)
    values (co, 'T-F-' || to_char(cur, 'YYYY') || '-' || (1000 + nb), r.client_id, r.order_id, case when nb % 11 = 0 then round(r.ht * 0.95) else r.ht end, cur, due,
            (case when due < current_date then case when u < 0.87 then 'paid' else 'overdue' end when u < 0.3 then 'paid' else 'sent' end)::invoice_status, pm, cur + time '11:00') returning id into x;
    insert into invoice_missions select x, unnest(r.ids);
  end loop;
  -- Devis, avoir, brouillons et facture annulée
  insert into invoices (company_id, number, kind, client_id, amount_ht, issued_at, due_at, status) values
    (co, 'T-D-' || to_char(now(), 'YYYY') || '-1001', 'quote', c[7], 18500, current_date - 3, current_date + 27, 'sent'), (co, 'T-D-' || to_char(now(), 'YYYY') || '-1002', 'quote', c[9], 96400, current_date - 1, current_date + 29, 'draft'),
    (co, 'T-A-' || to_char(now(), 'YYYY') || '-1001', 'credit_note', c[2], 1200, current_date - 8, null, 'sent'),
    (co, 'T-F-' || to_char(now(), 'YYYY') || '-1901', 'invoice', c[9], 1284750.5, current_date - 2, current_date + 88, 'draft'), (co, 'T-F-' || to_char(now(), 'YYYY') || '-1902', 'invoice', c[4], 7400, current_date - 20, current_date + 25, 'cancelled');
  -- Historique de relances des factures en retard
  insert into reminder_log (company_id, invoice_id, client_id, step, offset_days, channel, status, error, created_at)
  select co, i.id, i.client_id, z1.step, z1.off, 'email', z1.st, z1.err, i.due_at + z1.off + time '08:00'
  from (select * from invoices where company_id = co and status = 'overdue' and number ~ '^T-F-\d{4}-1' order by due_at desc limit 9) i
  cross join (values ('before', -5, 'sent', null), ('due', 0, 'sent', null), ('after', 7, 'failed', '[TEST] adresse refusée')) z1(step, off, st, err)
  where i.due_at + z1.off < current_date on conflict do nothing;

  -- ---------- Demandes de suppression ----------
  insert into deletion_requests (company_id, table_name, record_id, label, reason, requested_by, status, decided_by, decided_at, created_at)
  select co, q.tb, q.id, '[TEST] ' || q.label, q.why, op, q.st, case when q.st <> 'pending' then me end, case when q.st <> 'pending' then now() - interval '2 days' end, now() - q.age from (
    select 'fuel_vouchers' tb, id, ref label, 'Bon saisi deux fois' why, 'pending' st, interval '3 hours' age from fuel_vouchers where company_id = co and ref = 'BG-T1003'
    union all select 'missions', id, ref, 'Mission créée par erreur, le client a annulé par téléphone avant le départ du camion', 'pending', interval '1 day' from missions where company_id = co and ref ~ '^T-\d{4}-1005$'
    union all select 'clients', c[10], 'Aciers du Détroit', 'Doublon', 'rejected', interval '4 days' union all select 'missions', gen_random_uuid(), 'T-2026-0999', null, 'approved', interval '6 days') q;

  -- ---------- Autres sociétés (portail et bourse) ----------
  for r in select * from (values (1,'Messagerie du Maghreb [TEST]','MA','MAD','cmi','pro','active',null,200), (2,'Transportes Andalucía [TEST]','ES','EUR','stripe','enterprise','active',null,150), (3,'Trans Sahel [TEST]','SN','EUR','stripe','starter','past_due',null,120),
                                 (4,'Fret Oriental [TEST]','MA','MAD','cmi','starter','trial',9,5), (5,'Convoi Express [TEST]','MA','MAD','cmi','pro','suspended',null,260)) q(i, name, country, cur, gw, plan, st, tr, age) loop
    insert into companies (name, country, currency, gateway, plan_id, status, trial_ends_at, created_at) values (r.name, r.country, r.cur, r.gw, r.plan, r.st, current_date + r.tr, now() - make_interval(days => r.age)) returning id into x; tn := tn || x;
    insert into vehicles (company_id, plate, model, kind) select x, 'TEST-' || r.i || '-' || g, 'Volvo FH 500', 'truck' from generate_series(1, 2 + r.i % 3) g;
    insert into missions (company_id, ref, origin, destination, price, planned_at, started_at, delivered_at, status, created_at)
      select x, 'T-' || g, city[1 + g % 14], city[1 + (g + 3) % 14], 3000 + g * 120, now() - make_interval(days => g * 3 + (case when r.st in ('suspended','past_due') then 35 else 0 end)), now() - make_interval(days => g * 3 + 36), now() - make_interval(days => g * 3 - 1 + (case when r.st in ('suspended','past_due') then 35 else 0 end)), 'delivered',
             now() - make_interval(days => g * 3 + (case when r.st in ('suspended','past_due') then 35 else 0 end)) from generate_series(1, case r.st when 'trial' then 1 else 14 end) g;
    if r.st <> 'trial' then
      for t in 1..4 loop
        cur := (date_trunc('month', now()) - make_interval(months => t))::date;
        insert into platform_invoices (company_id, number, plan_id, period_start, period_end, amount, currency, status, due_at, paid_at, created_at)
        select x, 'TEST-' || to_char(cur, 'YYYY-MM') || '-' || r.i, p.id, cur, (cur + interval '1 month')::date - 1, case r.cur when 'MAD' then p.price_mad else p.price_eur end, r.cur,
               case when r.st in ('past_due','suspended') and t <= 1 then 'open' when r.st = 'suspended' and t = 2 then 'failed' else 'paid' end, cur + 5, case when r.st in ('past_due','suspended') and t <= 2 then null else cur + 3 end, cur from plans p where p.id = r.plan returning id into y;
        insert into payments (company_id, purpose, platform_invoice_id, provider, amount, currency, status, provider_ref, note, paid_on, created_at)
        select company_id, 'subscription', id, case when r.gw = 'stripe' then 'stripe' when t % 2 = 0 then 'transfer' else 'cmi' end, amount, currency, case status when 'paid' then 'paid' when 'failed' then 'failed' else 'pending' end, 'TEST-' || r.i || '-' || t, '[TEST]', period_start + 3, period_start + 3 from platform_invoices where id = y;
      end loop;
    end if;
    insert into support_tickets (company_id, subject, priority, status, created_at) values (x, '[TEST] ' || (array['Export des missions en Excel','Factura en español con dos decimales','Paiement refusé par la banque','Comment inviter un chauffeur ?','Réactivation du compte'])[r.i], (array['low','normal','high','normal','high'])[r.i], (array['open','pending','open','closed','open'])[r.i], now() - make_interval(days => r.i)) returning id into y;
    insert into ticket_messages (ticket_id, body, is_staff, created_at) values (y, 'Bonjour, pouvez-vous nous aider sur ce point ? Merci.', false, now() - make_interval(days => r.i));
    if r.i in (2, 4) then insert into ticket_messages (ticket_id, author, body, is_staff, created_at) values (y, me, 'Bonjour, c''est noté. Nous revenons vers vous aujourd''hui.', true, now() - make_interval(days => r.i) + interval '2 hours'); end if;
    insert into feedback (company_id, score, comment, created_at) values (x, (array[9,8,4,10,2])[r.i], '[TEST] ' || (array['Le suivi en direct a changé notre quotidien.','Muy práctico para el conductor.','Trop de temps pour créer une facture.','Simple et clair.','Compte suspendu trop vite.'])[r.i], now() - make_interval(days => r.i * 6));
    insert into tenant_notes (company_id, author, body) values (x, me, '[TEST] Appel de suivi prévu.');
  end loop;
  insert into plan_changes (company_id, from_plan, to_plan, timing, status, note, created_at) values (tn[1], 'pro', 'enterprise', 'now', 'pending', '[TEST] 30 camions de plus en janvier', now() - interval '5 hours');

  -- ---------- Bourse de fret : annonces, propositions dans les deux sens, commissions déjà réglées ----------
  for t in 1..7 loop
    insert into freight_posts (company_id, company_name, type, origin, origin_lat, origin_lng, destination, dest_lat, dest_lng, ready_date, vehicle_kind, capacity, price, note, status, created_at)
    values (case when t <= 3 then co else tn[1 + t % 2] end, '-', case when t % 2 = 0 then 'offer' else 'request' end, city[t], lat[t], lng[t], city[t + 6], lat[t + 6], lng[t + 6], current_date + (case when t in (2, 5) then -20 else t end), 'truck', (18 + t) || ' t', 4200 + t * 700,
            '[TEST] ' || (array['Palettes, hayon demandé','Retour à vide, départ souple','Chargement de nuit','Température dirigée 2 à 8 °C','Colis de grande longueur, bâche coulissante et sangles obligatoires','Convoi douanier','Conteneur 40 pieds'])[t], case when t in (2, 5) then 'closed' else 'open' end, now() - make_interval(days => case when t in (2, 5) then 25 else t end)) returning id into x;
    if t in (1, 3) then insert into freight_deals (post_id, from_company_id, from_company_name, price, message, status, created_at) values (x, tn[1], '-', 4000 + t * 700, 'Camion disponible demain matin.', 'sent', now() - interval '4 hours'), (x, tn[2], '-', 4500 + t * 700, 'Precio cerrado, peajes incluidos.', case when t = 1 then 'sent' else 'declined' end, now() - interval '7 hours'); end if;
    if t in (4, 6) then insert into freight_deals (post_id, from_company_id, from_company_name, price, message, status, created_at) values (x, co, '-', 5000 + t * 600, 'Nous pouvons charger à la date demandée.', case when t = 4 then 'sent' else 'declined' end, now() - interval '1 day'); end if;
    if t in (2, 5) then
      insert into freight_deals (post_id, from_company_id, from_company_name, price, message, status, commission, created_at)
      values (x, case when t = 2 then tn[1] else co end, '-', 6000 + t * 400, 'Accord pour ce prix.', 'accepted', round((6000 + t * 400) * (select commission_pct from platform_settings) / 100, 2), now() - interval '24 days') returning id into y;
      if t = 2 then z := y; end if;
      insert into platform_fees (company_id, deal_id, side, counterpart, origin, destination, base, pct, amount, currency, waived_at, waive_reason, created_at)
      select q.who, y, q.side, q.other, city[t], city[t + 6], 6000 + t * 400, ps.commission_pct, greatest(round((6000 + t * 400) * ps.commission_pct / 100, 2), 1), 'MAD', case when t = 5 and q.who = co then now() - interval '20 days' end, case when t = 5 and q.who = co then '[TEST] Geste commercial' end, now() - interval '24 days'
      from platform_settings ps, (values (case when t = 2 then co else tn[2] end, 'publisher', case when t = 2 then 'Messagerie du Maghreb [TEST]' else my_name end), (case when t = 2 then tn[1] else co end, 'responder', case when t = 2 then my_name else 'Transportes Andalucía [TEST]' end)) q(who, side, other);
    end if;
  end loop;

  -- ---------- Abonnement TUFU de la société : 5 mois passés, tous réglés ----------
  for t in 2..6 loop
    cur := (date_trunc('month', now()) - make_interval(months => t))::date;
    insert into platform_invoices (company_id, number, plan_id, period_start, period_end, amount, currency, status, due_at, paid_at, created_at)
    select co, 'TEST-' || to_char(cur, 'YYYY-MM') || '-0', p.id, cur, (cur + interval '1 month')::date - 1, p.price_mad + case when t = 2 then coalesce((select sum(amount) from platform_fees where company_id = co and deal_id = z), 0) else 0 end, 'MAD', 'paid', cur + 5, cur + 4, cur from plans p where p.id = 'pro' returning id into x;
    if t = 2 then update platform_fees set invoice_id = x where company_id = co and deal_id = z; end if;
    insert into payments (company_id, purpose, platform_invoice_id, provider, amount, currency, status, provider_ref, note, paid_on, created_at)
    select co, 'subscription', id, (array['transfer','cheque','cash','transfer','cmi'])[t - 1], amount, 'MAD', 'paid', 'TEST-0-' || t, '[TEST]', cur + 4, cur + 4 from platform_invoices where id = x;
  end loop;

  -- ---------- Support, avis ----------
  for r in select * from (values (1,'Position qui ne s''affiche pas sur l''iPhone d''un chauffeur','high','open',1),(2,'Ajouter une colonne au PDF','normal','pending',4),(3,'Question sur la TVA à 14 %','low','closed',30)) q(i, subj, pr, st, age) loop
    insert into support_tickets (company_id, subject, priority, status, created_by, created_at) values (co, '[TEST] ' || r.subj, r.pr, r.st, me, now() - make_interval(days => r.age)) returning id into x;
    insert into ticket_messages (ticket_id, author, body, is_staff, created_at) values (x, me, 'Bonjour, voici le détail de notre demande. Le problème apparaît depuis hier, sur un seul téléphone.', false, now() - make_interval(days => r.age));
    if r.i > 1 then insert into ticket_messages (ticket_id, author, body, is_staff, created_at) values (x, me, 'Bonjour, merci pour ces précisions. Nous avons trouvé la cause et vous tenons au courant.', true, now() - make_interval(days => r.age) + interval '3 hours'); end if;
  end loop;
  insert into feedback (company_id, user_id, score, comment, created_at) values (co, me, 9, '[TEST] Les rapports sont très utiles.', now() - interval '12 days');

  -- ---------- Portail : prospects, incidents, erreurs, annonce ----------
  insert into leads (company_name, contact_name, email, phone, city, country, fleet_size, source, stage, notes, created_at) values
    ('Logistique Doukkala','M. Naciri','naciri@example.com','+212522001101','El Jadida','MA',14,'landing','new','[TEST]', now() - interval '3 hours'), ('Rapid Cargo Tanger','Mme Bakkali','bakkali@example.com','+212522001102','Tanger','MA',32,'landing','contacted','[TEST] Rappeler jeudi', now() - interval '3 days'),
    ('Transports Zemmour','M. Raji','raji@example.com',null,'Khémisset','MA',6,'salon','demo','[TEST]', now() - interval '9 days'), ('Iberia Frío Sur','Sra. Morales','morales@example.com','+34600000000','Algésiras','ES',48,'landing','won','[TEST]', now() - interval '25 days'), ('Sahel Trans','M. Diop','diop@example.com',null,'Dakar','SN',9,'landing','lost','[TEST] Budget repoussé', now() - interval '40 days');
  insert into incidents (title, severity, status, started_at, resolved_at, postmortem) values
    ('[TEST] Lenteur du suivi en direct','minor','monitoring', now() - interval '5 hours', null, null), ('[TEST] Envoi des emails interrompu','major','resolved', now() - interval '16 days', now() - interval '16 days' + interval '95 minutes','Clé expirée chez le fournisseur. Une alerte prévient désormais 10 jours avant.'), ('[TEST] Site inaccessible','critical','resolved', now() - interval '61 days', now() - interval '61 days' + interval '22 minutes','Certificat non renouvelé.');
  insert into client_errors (company_id, app, release, message, stack, url, created_at)
    select case when g % 3 = 0 then tn[1] else co end, 'web', 'test', (array['[TEST] Failed to fetch','[TEST] Cannot read properties of undefined (reading ''plate'')','[TEST] ResizeObserver loop completed'])[1 + g % 3], 'test', '/missions', now() - make_interval(hours => g * 9) from generate_series(1, 14) g;
  insert into announcements (title, body, audience, created_at) values ('[TEST] Nouvelle version de l''app chauffeur', 'La version 0.7.0 affiche les papiers du chauffeur et leur date de validité.', 'all', now() - interval '1 day');

  -- ---------- Tout est remis en marche ----------
  foreach trg in array array['missions:zz_notify','invoices:zz_notify','deletion_requests:zz_notify','support_tickets:zz_notify','ticket_messages:zz_notify','ticket_messages:reopen',
    'feedback:feedback_low_score','freight_deals:zz_notify','freight_deals:freight_deals_fees','companies:zz_notify','companies:companies_welcome','payments:zz_notify','payments:payments_events',
    'platform_invoices:zz_notify','platform_invoices:platform_invoices_credit','platform_invoices:platform_invoices_aa_fees','platform_invoices:platform_invoices_foreign_fees',
    'leads:zz_notify','incidents:zz_notify','announcements:zz_notify'] loop
    execute format('alter table %I enable trigger %I', split_part(trg, ':', 1), split_part(trg, ':', 2));
  end loop;
end $$;

-- Cloche : les alertes du matin (papiers, factures en retard) tout de suite. La tâche quotidienne ne les renverra pas.
select notify_daily_alerts();

-- Bilan
select (select count(*) from missions where ref like 'T-%') missions, (select count(*) from invoices where number like 'T-%') factures,
       (select count(*) from fuel_vouchers where ref like 'BG-T%') bons, (select count(*) from client_orders where reference like 'TEST-PO-%') ordres,
       (select count(*) from companies where name like '%[TEST]') societes, (select count(*) from pg_trigger where not tgisinternal and tgenabled = 'D' and tgrelid::regclass::text !~ '\.') coupes;
