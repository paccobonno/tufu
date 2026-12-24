-- 0011 : « Sortie sous condition » devient « Sortie sous scellés » (valeur 'sealed').
alter table missions drop constraint if exists missions_exit_controls_check;
update missions set exit_controls = array_replace(exit_controls, 'conditional', 'sealed') where 'conditional' = any(exit_controls);
alter table missions add constraint missions_exit_controls_check
  check (exit_controls <@ array['sealed','weighing','scanner','customs_convoy']::text[]);
