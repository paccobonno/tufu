-- 0010 : types de sortie et de contrôle d'une mission (un, plusieurs ou les quatre).
alter table missions add column if not exists exit_controls text[] not null default '{}';
alter table missions drop constraint if exists missions_exit_controls_check;
alter table missions add constraint missions_exit_controls_check
  check (exit_controls <@ array['conditional','weighing','scanner','customs_convoy']::text[]);
