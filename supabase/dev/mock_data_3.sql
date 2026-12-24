-- Données de TEST : agrément de transport et vignette des véhicules de test (une alerte expirée, une proche, le reste à jour).
-- À lancer après la migration 0015. Les quantités des missions existantes sont déjà converties par la migration.
do $$
declare co uuid := (select p.company_id from profiles p join auth.users u on u.id = p.id
                    where u.email = 'contact.nsftrading@gmail.com' and p.role = 'owner' limit 1);
begin
  update vehicles v set
    agrement_until = current_date + x.ag, vignette_until = current_date + x.vi
  from (values ('48213-A-6', -3, 40), ('71590-B-1', 12, 200), ('77120-D-19', 180, -1), ('3321-H-48', 300, 25), ('90012-A-26', 90, 330), ('55102-H-1', 400, 365)) as x(plate, ag, vi)
  where v.company_id = co and v.plate = x.plate;
end $$;
