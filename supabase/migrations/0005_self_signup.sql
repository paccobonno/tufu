-- TUFU — inscription en libre-service : un nouvel utilisateur crée sa société et en devient propriétaire.
-- Essai gratuit de 14 jours (offre Starter). L'email de bienvenue part via le trigger companies_welcome.
create or replace function register_company(p_company text, p_full_name text, p_phone text default null,
                                            p_country text default 'MA', p_locale text default 'fr')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_company uuid; v_country text := upper(coalesce(nullif(trim(p_country), ''), 'MA'));
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from profiles where id = v_uid) then raise exception 'already_registered'; end if;
  if length(trim(coalesce(p_company, ''))) < 2 or length(trim(coalesce(p_full_name, ''))) < 2 then raise exception 'invalid_input'; end if;
  if not hit_rate_limit('register:' || v_uid::text, 3, 3600) then raise exception 'rate_limited'; end if;

  insert into companies (name, country, currency, gateway)
  values (left(trim(p_company), 120), v_country,
          case when v_country = 'MA' then 'MAD' else 'EUR' end,
          case when v_country = 'MA' then 'cmi' else 'stripe' end)
  returning id into v_company;

  insert into profiles (id, company_id, full_name, email, role, locale)
  values (v_uid, v_company, left(trim(p_full_name), 120), (select email from auth.users where id = v_uid), 'owner',
          case when p_locale in ('fr','ar','en','es') then p_locale else 'fr' end);

  update company_settings set phone = left(p_phone, 40), email = (select email from auth.users where id = v_uid)
  where company_id = v_company;
  return v_company;
end $$;
revoke all on function register_company(text, text, text, text, text) from public, anon;
grant execute on function register_company(text, text, text, text, text) to authenticated;
