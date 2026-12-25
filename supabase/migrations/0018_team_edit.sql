-- 0018 : modification des membres de l'équipe par le propriétaire (nom, accès, statut, email).
-- Le nom, l'accès et le statut passent par la RLS « owner manage ». L'email est l'identifiant de connexion :
-- il change dans auth.users (fonction serveur « update-member » ou confirmation par l'intéressé), jamais dans profiles seul.

create or replace function guard_profile_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' then
    if new.id is distinct from old.id or new.company_id is distinct from old.company_id then raise exception 'member_fixed_fields'; end if;
    if new.email is distinct from old.email then raise exception 'member_email_direct'; end if;
    -- On ne se retire pas son propre accès : la société garde toujours un propriétaire actif.
    if old.id = auth.uid() and (new.role is distinct from old.role or new.active is distinct from old.active) then raise exception 'member_own_access'; end if;
    if new.full_name is distinct from old.full_name then
      new.full_name := btrim(new.full_name);
      if new.full_name = '' then raise exception 'member_name_required'; end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_update on profiles;
create trigger guard_update before update on profiles for each row execute function guard_profile_update();

-- Fiche chauffeur : créée (ou rattachée) quand un membre devient chauffeur, et nom tenu à jour.
create or replace function sync_driver_from_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'driver' and old.role <> 'driver' and not exists (select 1 from drivers where user_id = new.id) then
    if (select count(*) from drivers where company_id = new.company_id and user_id is null and lower(btrim(full_name)) = lower(btrim(new.full_name))) = 1 then
      update drivers set user_id = new.id
       where company_id = new.company_id and user_id is null and lower(btrim(full_name)) = lower(btrim(new.full_name));
    else
      insert into drivers (company_id, user_id, full_name) values (new.company_id, new.id, new.full_name);
    end if;
  end if;
  if new.full_name is distinct from old.full_name then
    update drivers set full_name = new.full_name where user_id = new.id and company_id = new.company_id;
  end if;
  return null;
end $$;
revoke all on function sync_driver_from_profile() from public, anon, authenticated;
drop trigger if exists sync_driver on profiles;
create trigger sync_driver after update of role, full_name on profiles for each row execute function sync_driver_from_profile();

-- L'email affiché suit toujours l'email de connexion.
create or replace function sync_profile_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles set email = new.email where id = new.id and email is distinct from new.email;
  return null;
end $$;
revoke all on function sync_profile_email() from public, anon, authenticated;
drop trigger if exists tufu_sync_profile_email on auth.users;
create trigger tufu_sync_profile_email after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function sync_profile_email();
