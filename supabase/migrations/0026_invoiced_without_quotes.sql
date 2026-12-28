-- Prix repris d'un ordre client sur une facture : un devis n'est pas une facture (il ne réduit pas le reste à facturer),
-- un avoir rend au contraire son montant à facturer.
create or replace function fill_invoice_from_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare o client_orders; done numeric;
begin
  if new.order_id is null then return new; end if;
  select * into o from client_orders where id = new.order_id and company_id = new.company_id;
  if not found then return new; end if;
  if new.client_id is null then new.client_id := o.client_id; end if;
  if coalesce(new.amount_ht, 0) = 0 and o.price > 0 then
    select coalesce(sum(case when kind = 'credit_note' then -amount_ht else amount_ht end), 0) into done from invoices
      where order_id = o.id and status <> 'cancelled' and kind <> 'quote' and id <> coalesce(new.id, gen_random_uuid());
    new.amount_ht := greatest(o.price - done, 0);
  end if;
  return new;
end $$;
