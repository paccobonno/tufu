-- Offres : l'administrateur peut retirer une offre de la vente (plans.active). Les sociétés qui l'ont la gardent ;
-- elle disparaît de la page d'accueil et des choix proposés aux propriétaires (request_plan_change la refuse déjà).

-- Toujours au moins une offre en vente ; chaque changement est noté dans le journal d'audit.
create or replace function guard_plan_active() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.active is not distinct from old.active then return new; end if;
  if not new.active then
    perform pg_advisory_xact_lock(hashtext('plans.active'));   -- deux retraits simultanés ne vident pas la liste
    if not exists (select 1 from plans where active and id <> new.id) then raise exception 'plan_last_active'; end if;
  end if;
  insert into audit_log (actor, actor_kind, action, target)
    values (auth.uid(), 'admin', case when new.active then 'plan_enabled' else 'plan_disabled' end, new.id);
  return new;
end $$;
revoke all on function guard_plan_active() from public, anon, authenticated;
drop trigger if exists guard_plan_active on plans;
create trigger guard_plan_active before update of active on plans for each row execute function guard_plan_active();

-- Une nouvelle société ne démarre jamais sur une offre retirée : première offre en vente à la place.
create or replace function default_open_plan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from plans where id = new.plan_id and active) then
    new.plan_id := coalesce((select id from plans where active order by sort, id limit 1), new.plan_id);
  end if;
  return new;
end $$;
revoke all on function default_open_plan() from public, anon, authenticated;
drop trigger if exists default_open_plan on companies;
create trigger default_open_plan before insert on companies for each row execute function default_open_plan();
