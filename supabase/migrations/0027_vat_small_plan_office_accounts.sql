-- TVA du transport routier à 10 % (l'ancien taux de 14 % n'existe plus au Maroc depuis le 1er janvier 2026),
-- offre « Petite flotte », et limites claires : `vehicle_limit` = véhicules ET comptes chauffeur (un par véhicule),
-- `user_limit` = comptes bureau (propriétaire et opérateurs).

-- ---------- TVA ----------
-- Les factures existantes gardent leur taux ; seules les prochaines partent à 10 %.
alter table company_settings alter column vat_transport set default 10;
alter table invoices alter column vat_rate set default 10;
update company_settings s set vat_transport = 10 from companies c where c.id = s.company_id and c.country = 'MA' and s.vat_transport = 14;

-- ---------- Offres ----------
insert into plans (id, name, price_mad, price_eur, price_usd, vehicle_limit, user_limit, features, active, sort)
values ('small', 'Petite flotte', 249, 25, 27, 3, 2, '{live,fleet,fuel,billing}', true, 0)
on conflict (id) do nothing;
-- L'ancienne limite d'utilisateurs mélangeait bureau et chauffeurs (Starter 7, Pro 30).
update plans set vehicle_limit = 5, user_limit = 3 where id = 'starter';
update plans set vehicle_limit = 20, user_limit = 10 where id = 'pro';
update plans set vehicle_limit = null, user_limit = null where id = 'enterprise';

-- ---------- Comptes bureau (propriétaire, opérateurs) et comptes chauffeur (autant que de véhicules) ----------
create or replace function plan_room(p_company uuid, p_what text, p_except uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select in_trial(c) or case p_what
      when 'vehicles' then p.vehicle_limit is null or (select count(*) from vehicles v where v.company_id = c.id and v.id is distinct from p_except) < p.vehicle_limit
      when 'drivers' then p.vehicle_limit is null or (select count(*) from profiles m where m.company_id = c.id and m.active and m.role = 'driver' and m.id is distinct from p_except) < p.vehicle_limit
      else p.user_limit is null or (select count(*) from profiles m where m.company_id = c.id and m.active and m.role <> 'driver' and m.id is distinct from p_except) < p.user_limit end
    from companies c join plans p on p.id = c.plan_id where c.id = p_company), true)
$$;

create or replace function check_plan_limit() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated','service_role') then
    if tg_table_name = 'vehicles' then
      if not plan_room(new.company_id, 'vehicles', new.id) then raise exception 'plan_vehicle_limit'; end if;
    -- Un compte déjà ouvert n'est jamais bloqué. Un membre qui passe du bureau à la conduite (ou l'inverse) est contrôlé.
    elsif new.active and not exists (select 1 from profiles where id = new.id and active and (role = 'driver') = (new.role = 'driver')) then
      if new.role = 'driver' then
        if not plan_room(new.company_id, 'drivers', new.id) then raise exception 'plan_driver_limit'; end if;
      elsif not plan_room(new.company_id, 'users', new.id) then raise exception 'plan_user_limit'; end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists plan_limit on profiles;
create trigger plan_limit before insert or update of active, role on profiles for each row execute function check_plan_limit();

create or replace function plan_change_quote(p_plan text, p_company uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c companies; inv platform_invoices; pl plans; d numeric; v_company uuid; v integer; u integer; dr integer;
begin
  v_company := case when p_company is not null and is_platform_admin() then p_company when is_owner() then my_company() end;
  select * into c from companies where id = v_company;
  select * into pl from plans where id = p_plan;
  if c.id is null or pl.id is null then raise exception 'not_allowed'; end if;
  d := plan_price(p_plan, c.currency) - plan_price(c.plan_id, c.currency);
  inv := current_platform_invoice(c.id);
  select count(*) into v from vehicles where company_id = c.id;
  select count(*) into u from profiles where company_id = c.id and active and role <> 'driver';
  select count(*) into dr from profiles where company_id = c.id and active and role = 'driver';
  return jsonb_build_object('from', c.plan_id, 'to', p_plan, 'currency', c.currency, 'difference', d,
    'effect', case when inv.id is null or d = 0 then 'none' when invoice_editable(inv) then 'update' when d > 0 then 'invoice' else 'credit' end,
    'next_date', next_billing_date(c.id), 'vehicles', v, 'users', u, 'drivers', dr, 'vehicle_limit', pl.vehicle_limit, 'user_limit', pl.user_limit,
    'fits', v <= coalesce(pl.vehicle_limit, v) and dr <= coalesce(pl.vehicle_limit, dr) and u <= coalesce(pl.user_limit, u));
end $$;
