-- Données de TEST des nouveautés (ordres de transport, types de sortie, scellés, annulation, moyens de paiement).
-- À lancer APRÈS mock_data.sql et après les migrations 0008 à 0013. Lignes reconnaissables : ordres « TEST-PO-… »,
-- factures « T-F-… ». mock_data_cleanup.sql retire aussi ces lignes.
do $$
declare
  co uuid := (select p.company_id from profiles p join auth.users u on u.id = p.id
              where u.email = 'contact.nsftrading@gmail.com' and p.role = 'owner' limit 1);
  cl uuid; o uuid; i int;
  names text[] := array['Cosumar SA','Lesieur Cristal','Centrale Danone','OCP Logistique'];
  refs text[] := array['TEST-PO-2026-4521','TEST-PO-2026-4522','TEST-PO-2026-4523','TEST-PO-2026-4524'];
  labels text[] := array['Sucre — campagne de décembre','Huile — réassort Nord','Produits frais — tournée Fès','Engrais — export Jorf Lasfar'];
  prices numeric[] := array[15000, 12000, 9500, 14000];
  onotes text[] := array['Livraison quai 3, appeler Mme Alaoui avant arrivée','Bon de livraison signé obligatoire','Camion frigorifique, 4 °C max', null];
  sts text[] := array['in_progress','in_progress','done','open'];
begin
  if co is null then raise exception 'Aucune société propriétaire trouvée pour cet email'; end if;
  if not exists (select 1 from missions where company_id = co and ref = 'T-2026-0001') then
    raise exception 'Lancez d''abord mock_data.sql';
  end if;

  -- 4 ordres de transport avec prix, reliés à 2 missions chacun (clients 1 à 4)
  for i in 1..4 loop
    select id into cl from clients where company_id = co and name = names[i] and notes = '[TEST]' limit 1;
    insert into client_orders (company_id, reference, label, client_id, order_date, status, price, notes)
    values (co, refs[i], labels[i], cl, current_date - (20 - i * 3), sts[i], prices[i], onotes[i])
    on conflict (company_id, client_id, reference) do update set price = excluded.price, label = excluded.label, notes = excluded.notes
    returning id into o;
    update missions set order_id = o, notes = coalesce(notes, onotes[i])
      where company_id = co and ref in ('T-2026-' || lpad(i::text, 4, '0'), 'T-2026-' || lpad((i + 6)::text, 4, '0'));
    update invoices set order_id = o where company_id = co and number = 'T-F-2026-' || lpad(i::text, 4, '0');
  end loop;

  -- Types de sortie / contrôle (avec n° de scellés quand « sous scellés »)
  update missions set exit_controls = '{sealed,customs_convoy}', seal_number = 'SC-004512' where company_id = co and ref = 'T-2026-0001';
  update missions set exit_controls = '{weighing}' where company_id = co and ref = 'T-2026-0002';
  update missions set exit_controls = '{scanner,weighing}' where company_id = co and ref = 'T-2026-0003';
  update missions set exit_controls = '{sealed,weighing,scanner,customs_convoy}', seal_number = 'SC-004530, SC-004531' where company_id = co and ref = 'T-2026-0005';
  update missions set exit_controls = '{customs_convoy}' where company_id = co and ref = 'T-2026-0009';

  -- Mission annulée avec son motif
  update missions set cancel_reason = 'Client a reporté la livraison (stock plein)' where company_id = co and ref = 'T-2026-0012';

  -- Moyens de paiement des factures
  update invoices set payment_method = 'transfer' where company_id = co and number = 'T-F-2026-0004';
  insert into invoices (company_id, number, client_id, order_id, amount_ht, issued_at, due_at, status, payment_method)
  select co, x.num, o2.client_id, o2.id, x.ht, current_date - x.age, current_date - x.age + 30, x.st::invoice_status, x.pm
  from (values ('T-F-2026-0007', 'TEST-PO-2026-4523', 9500, 18, 'paid', 'cheque'),
               ('T-F-2026-0008', 'TEST-PO-2026-4521', 6000, 10, 'paid', 'cash'),
               ('T-F-2026-0009', 'TEST-PO-2026-4522', 7000, 6, 'sent', 'bill')) as x(num, oref, ht, age, st, pm)
  join client_orders o2 on o2.company_id = co and o2.reference = x.oref
  where not exists (select 1 from invoices where company_id = co and number = x.num);

  -- Module « Paiement en ligne » activé pour cette société (visible seulement si le portail l'autorise)
  update company_settings set addon_payments = true where company_id = co;
end $$;
