-- 0012 : numéro de scellés, motif d'annulation des missions, paiement par carte piloté par la plateforme.

-- Numéro de scellés : obligatoire quand « Sortie sous scellés » est cochée.
alter table missions add column if not exists seal_number text;
alter table missions add constraint missions_seal_number_check
  check (not ('sealed' = any(exit_controls)) or coalesce(btrim(seal_number), '') <> '');

-- Motif d'annulation : obligatoire pour une mission annulée.
alter table missions add column if not exists cancel_reason text;
update missions set cancel_reason = 'Non renseigné' where status = 'cancelled' and coalesce(btrim(cancel_reason), '') = '';
alter table missions add constraint missions_cancel_reason_check
  check (status <> 'cancelled' or coalesce(btrim(cancel_reason), '') <> '');

-- Paiement en ligne par carte : interrupteur général de la plateforme + module (add-on) par société.
alter table platform_settings add column if not exists card_payments boolean not null default false;
alter table company_settings add column if not exists addon_payments boolean not null default false;

create or replace function online_payments_allowed(company uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select card_payments from platform_settings), false)
     and coalesce((select addon_payments from company_settings where company_id = company), false)
$$;
