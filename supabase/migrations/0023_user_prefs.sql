-- 0023 : disposition de la page Rapports (modules affichés, ordre, période), gardée par personne sur tous ses appareils.
create table if not exists user_prefs (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  reports jsonb not null default '{}' check (jsonb_typeof(reports) = 'object' and pg_column_size(reports) < 8000),
  updated_at timestamptz not null default now()
);
alter table user_prefs enable row level security;
drop policy if exists "own" on user_prefs;
create policy "own" on user_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
