-- 0009 : prix sur l'ordre de transport, repris automatiquement par les missions et les factures.
alter table client_orders add column if not exists price numeric not null default 0 check (price >= 0);
alter table missions add column if not exists notes text;

-- Mission liée à un ordre : client, prix et note repris de l'ordre quand ils ne sont pas saisis.
create or replace function fill_mission_from_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare o client_orders;
begin
  if new.order_id is null then return new; end if;
  select * into o from client_orders where id = new.order_id and company_id = new.company_id;
  if not found then return new; end if;
  if new.client_id is null then new.client_id := o.client_id; end if;
  if coalesce(new.price, 0) = 0 then new.price := o.price; end if;
  if coalesce(new.notes, '') = '' then new.notes := o.notes; end if;
  return new;
end $$;

-- Facture liée à un ordre : client repris ; montant HT = prix de l'ordre moins ce qui est déjà facturé.
create or replace function fill_invoice_from_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare o client_orders; done numeric;
begin
  if new.order_id is null then return new; end if;
  select * into o from client_orders where id = new.order_id and company_id = new.company_id;
  if not found then return new; end if;
  if new.client_id is null then new.client_id := o.client_id; end if;
  if coalesce(new.amount_ht, 0) = 0 and o.price > 0 then
    select coalesce(sum(amount_ht), 0) into done from invoices
      where order_id = o.id and status <> 'cancelled' and id <> coalesce(new.id, gen_random_uuid());
    new.amount_ht := greatest(o.price - done, 0);
  end if;
  return new;
end $$;

drop trigger if exists missions_fill_client on missions;
drop trigger if exists invoices_fill_client on invoices;
create trigger missions_fill_from_order before insert or update of order_id on missions for each row execute function fill_mission_from_order();
create trigger invoices_fill_from_order before insert or update of order_id on invoices for each row execute function fill_invoice_from_order();
