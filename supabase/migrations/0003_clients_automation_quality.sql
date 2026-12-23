-- TUFU — clients et relances automatiques, automatisations (emails du cycle de vie),
-- prospects, fiche société, satisfaction (NPS), erreurs remontées, incidents, durcissement sécurité.

-- ---------- Sécurité : les administrateurs doivent avoir validé la double authentification ----------
create or replace function is_platform_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from platform_admins where user_id = auth.uid())
          and coalesce(auth.jwt()->>'aal', '') = 'aal2' $$;

-- Limitation de débit générique (pages publiques, remontée d'erreurs)
create table rate_limits (
  key text not null, window_start timestamptz not null, hits integer not null default 1,
  primary key (key, window_start)
);
alter table rate_limits enable row level security;  -- aucune règle : accès via la fonction seulement
create or replace function hit_rate_limit(k text, max_hits integer, window_seconds integer) returns boolean
language plpgsql security definer set search_path = public as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / window_seconds) * window_seconds); n integer;
begin
  insert into rate_limits (key, window_start) values (k, w)
    on conflict (key, window_start) do update set hits = rate_limits.hits + 1 returning hits into n;
  delete from rate_limits where window_start < now() - interval '1 day';
  return n <= max_hits;
end $$;
revoke execute on function hit_rate_limit(text, integer, integer) from public, anon, authenticated;

-- ---------- Clients : contact et relances ----------
alter table clients
  add column contact_name text,
  add column whatsapp boolean not null default false,
  add column city text,
  add column payment_terms_days integer not null default 30,
  add column reminders_enabled boolean not null default true,
  add column reminder_channel text not null default 'email' check (reminder_channel in ('email','whatsapp','both')),
  add column language text not null default 'fr' check (language in ('fr','ar','en','es')),
  add column notes text;

alter table company_settings
  add column reminder_before_days integer not null default 3,
  add column reminder_on_due boolean not null default true,
  add column reminder_after_days integer[] not null default '{3,10,20}';

create table reminder_log (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  invoice_id uuid not null references invoices(id) on delete cascade,
  client_id uuid references clients(id) on delete set null,
  step text not null check (step in ('before','due','after','manual')),
  offset_days integer not null default 0,
  channel text not null check (channel in ('email','whatsapp')),
  status text not null default 'sent' check (status in ('sent','failed','skipped')),
  error text,
  created_at timestamptz not null default now()
);
-- Une relance automatique par étape et par canal, jamais deux
create unique index reminder_once on reminder_log (invoice_id, step, offset_days, channel) where step <> 'manual';
alter table reminder_log enable row level security;
create policy "office read" on reminder_log for select using (company_id = my_company() and is_office());

-- ---------- Automatisations : emails du cycle de vie ----------
create table automation_workflows (
  key text primary key,
  enabled boolean not null default true,
  steps integer[] not null,          -- jours relatifs à l'événement (négatif = avant)
  channel text not null default 'email' check (channel in ('email','whatsapp','in_app'))
);
insert into automation_workflows values
  ('welcome', true, '{0,1,3,7}', 'email'),
  ('trial_ending', true, '{-3,0}', 'email'),
  ('payment_paid', true, '{0}', 'email'),
  ('payment_failed', true, '{0,3,7}', 'email'),
  ('nps', true, '{30,120}', 'in_app'),
  ('inactive', true, '{14}', 'email'),
  ('invoice_reminder', true, '{-3,0,3,10,20}', 'email');

create table email_templates (
  workflow text not null references automation_workflows(key) on delete cascade,
  lang text not null check (lang in ('fr','ar','en','es')),
  subject text not null, body text not null,
  primary key (workflow, lang)
);
insert into email_templates values
  ('welcome', 'fr', 'Bienvenue sur TUFU, {{name}} !', 'Votre espace {{company}} est prêt. Connectez-vous ici : {{link}}
En 10 minutes : ajoutez vos véhicules, invitez vos chauffeurs, suivez-les en direct.'),
  ('welcome', 'ar', 'مرحباً بك في TUFU، {{name}}!', 'فضاء {{company}} جاهز. ادخل من هنا: {{link}}
في 10 دقائق: أضف مركباتك، ادعُ سائقيك، وتابعهم مباشرة.'),
  ('welcome', 'en', 'Welcome to TUFU, {{name}}!', 'Your {{company}} workspace is ready. Sign in here: {{link}}
In 10 minutes: add your vehicles, invite your drivers, track them live.'),
  ('welcome', 'es', '¡Bienvenido a TUFU, {{name}}!', 'Tu espacio {{company}} está listo: {{link}}
En 10 minutos: añade vehículos, invita conductores y síguelos en vivo.'),
  ('trial_ending', 'fr', 'Votre essai TUFU se termine le {{date}}', 'Pour garder vos données et le suivi en direct, activez l’offre {{plan}} ({{amount}}/mois) : {{link}}'),
  ('trial_ending', 'ar', 'تنتهي تجربتك في TUFU يوم {{date}}', 'للحفاظ على بياناتك، فعّل عرض {{plan}} ({{amount}}/شهر): {{link}}'),
  ('trial_ending', 'en', 'Your TUFU trial ends on {{date}}', 'To keep your data and live tracking, activate the {{plan}} plan ({{amount}}/month): {{link}}'),
  ('trial_ending', 'es', 'Tu prueba de TUFU termina el {{date}}', 'Para conservar tus datos, activa el plan {{plan}} ({{amount}}/mes): {{link}}'),
  ('payment_paid', 'fr', 'Paiement reçu — merci !', 'Nous avons bien reçu {{amount}} pour {{company}}. Votre facture : {{link}}'),
  ('payment_paid', 'ar', 'تم استلام الأداء — شكراً!', 'استلمنا {{amount}} لـ{{company}}. فاتورتك: {{link}}'),
  ('payment_paid', 'en', 'Payment received — thank you!', 'We received {{amount}} for {{company}}. Your invoice: {{link}}'),
  ('payment_paid', 'es', 'Pago recibido — ¡gracias!', 'Hemos recibido {{amount}} de {{company}}. Tu factura: {{link}}'),
  ('payment_failed', 'fr', 'Votre paiement TUFU n’a pas abouti', 'Le paiement de {{amount}} a été refusé. Réessayez ici pour éviter une interruption : {{link}}'),
  ('payment_failed', 'ar', 'لم يتم أداء اشتراك TUFU', 'تم رفض أداء {{amount}}. أعد المحاولة هنا لتفادي التوقف: {{link}}'),
  ('payment_failed', 'en', 'Your TUFU payment didn’t go through', 'The {{amount}} payment was declined. Try again here to avoid an interruption: {{link}}'),
  ('payment_failed', 'es', 'Tu pago de TUFU no se completó', 'El pago de {{amount}} fue rechazado. Reintenta aquí: {{link}}'),
  ('nps', 'fr', 'Une question rapide', 'Sur 10, recommanderiez-vous TUFU à un autre transporteur ?'),
  ('nps', 'ar', 'سؤال سريع', 'من 10، هل توصي بـTUFU لناقل آخر؟'),
  ('nps', 'en', 'A quick question', 'Out of 10, would you recommend TUFU to another carrier?'),
  ('nps', 'es', 'Una pregunta rápida', 'Del 1 al 10, ¿recomendarías TUFU a otro transportista?'),
  ('inactive', 'fr', 'Tout va bien, {{name}} ?', 'Nous ne vous avons pas vu depuis un moment. Besoin d’aide pour démarrer ? Répondez simplement à cet email.'),
  ('inactive', 'ar', 'هل كل شيء بخير، {{name}}؟', 'لم نرك منذ مدة. هل تحتاج مساعدة؟ رد على هذا البريد.'),
  ('inactive', 'en', 'All good, {{name}}?', 'We haven’t seen you in a while. Need help getting started? Just reply to this email.'),
  ('inactive', 'es', '¿Todo bien, {{name}}?', 'Hace tiempo que no te vemos. ¿Necesitas ayuda? Responde a este email.'),
  ('invoice_reminder', 'fr', 'Rappel : facture {{invoice}} — {{amount}}', 'Bonjour {{client}},
Sauf erreur de notre part, la facture {{invoice}} de {{amount}} arrive à échéance le {{due}}.
Vous pouvez la régler en ligne par carte : {{link}}
Merci de votre confiance.
{{company}}'),
  ('invoice_reminder', 'ar', 'تذكير: الفاتورة {{invoice}} — {{amount}}', 'مرحباً {{client}}،
نذكركم بأن الفاتورة {{invoice}} بمبلغ {{amount}} تستحق بتاريخ {{due}}.
يمكنكم أداؤها بالبطاقة عبر: {{link}}
شكراً لثقتكم.
{{company}}'),
  ('invoice_reminder', 'en', 'Reminder: invoice {{invoice}} — {{amount}}', 'Hello {{client}},
Invoice {{invoice}} for {{amount}} is due on {{due}}.
You can pay it online by card: {{link}}
Thank you for your business.
{{company}}'),
  ('invoice_reminder', 'es', 'Recordatorio: factura {{invoice}} — {{amount}}', 'Hola {{client}}:
La factura {{invoice}} de {{amount}} vence el {{due}}.
Puede pagarla en línea con tarjeta: {{link}}
Gracias por su confianza.
{{company}}');

-- File d'attente des événements (traitée par la fonction automations-run)
create table outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null,                 -- welcome, payment_paid, payment_failed, email…
  company_id uuid references companies(id) on delete cascade,
  payload jsonb not null default '{}',
  run_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','done','failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now()
);
create index on outbox (status, run_at);

create table message_log (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references companies(id) on delete cascade,
  workflow text, channel text not null, to_address text not null,
  status text not null check (status in ('sent','failed')),
  provider_id text, error text,
  created_at timestamptz not null default now()
);
create index on message_log (company_id, created_at desc);

create or replace function enqueue_company_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into outbox (kind, company_id) values ('welcome', new.id);
  return new;
end $$;
create trigger companies_welcome after insert on companies for each row execute function enqueue_company_created();

create or replace function enqueue_payment_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('paid','failed') and new.purpose = 'subscription' then
    insert into outbox (kind, company_id, payload) values ('payment_' || new.status, new.company_id, jsonb_build_object('payment_id', new.id));
  end if;
  return new;
end $$;
create trigger payments_events after update on payments for each row execute function enqueue_payment_event();

-- ---------- Prospects et notes commerciales (portail) ----------
create table leads (
  id uuid primary key default gen_random_uuid(),
  company_name text not null, contact_name text, email text, phone text, city text, country text default 'MA',
  fleet_size integer, source text default 'web', stage text not null default 'new' check (stage in ('new','contacted','demo','won','lost')),
  notes text, created_at timestamptz not null default now()
);
create table tenant_notes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  author uuid references auth.users(id) default auth.uid(),
  body text not null,
  created_at timestamptz not null default now()
);
alter table leads enable row level security;
alter table tenant_notes enable row level security;
create policy "admin" on leads for all using (is_platform_admin()) with check (is_platform_admin());
create policy "admin" on tenant_notes for all using (is_platform_admin()) with check (is_platform_admin());

-- ---------- Satisfaction : NPS dans l'app, ticket urgent si note basse ----------
create table feedback (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade default my_company(),
  user_id uuid not null default auth.uid() references auth.users(id),
  score integer not null check (score between 0 and 10),
  comment text,
  created_at timestamptz not null default now()
);
alter table feedback enable row level security;
create policy "member gives" on feedback for insert with check (company_id = my_company() and user_id = auth.uid());
create policy "own read" on feedback for select using (user_id = auth.uid() or is_platform_admin());

create or replace function feedback_escalate() returns trigger
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  if new.score <= 6 then
    insert into support_tickets (company_id, subject, priority, created_by)
      values (new.company_id, 'NPS ' || new.score || '/10', 'high', new.user_id) returning id into tid;
    insert into ticket_messages (ticket_id, author, body) values (tid, new.user_id, coalesce(nullif(new.comment, ''), '—'));
  end if;
  return new;
end $$;
create trigger feedback_low_score after insert on feedback for each row execute function feedback_escalate();

-- ---------- Fiabilité : erreurs remontées par les apps, incidents ----------
create table client_errors (
  id bigint generated always as identity primary key,
  company_id uuid, user_id uuid, app text not null default 'web', release text,
  message text not null, stack text, url text,
  created_at timestamptz not null default now()
);
alter table client_errors enable row level security;
create policy "admin" on client_errors for select using (is_platform_admin());

create or replace function report_error(app text, release text, message text, stack text, url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not hit_rate_limit('err:' || auth.uid(), 30, 3600) then return; end if;
  insert into client_errors (company_id, user_id, app, release, message, stack, url)
    values (my_company(), auth.uid(), left(app, 20), left(release, 40), left(message, 500), left(stack, 4000), left(url, 300));
end $$;

create table incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null, severity text not null default 'minor' check (severity in ('minor','major','critical')),
  status text not null default 'investigating' check (status in ('investigating','monitoring','resolved')),
  started_at timestamptz not null default now(), resolved_at timestamptz, postmortem text
);
alter table incidents enable row level security;
create policy "everyone reads" on incidents for select using (auth.uid() is not null);
create policy "admin" on incidents for all using (is_platform_admin()) with check (is_platform_admin());

-- ---------- Fiche société détaillée (portail) ----------
create or replace function admin_tenant_detail(tenant uuid) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare r jsonb; act integer; last_seen timestamptz; nps integer; v_status text; used numeric;
begin
  if not is_platform_admin() then raise exception 'platform admin only'; end if;
  select c.status into v_status from companies c where c.id = tenant;
  select max(u.last_sign_in_at) into last_seen from profiles p join auth.users u on u.id = p.id where p.company_id = tenant;
  select count(distinct date_trunc('day', created_at)) into act from missions where company_id = tenant and created_at > now() - interval '30 days';
  select score into nps from feedback where company_id = tenant order by created_at desc limit 1;
  select (select count(*) from vehicles where company_id = tenant)::numeric / nullif(p.vehicle_limit, 0) into used
    from companies c join plans p on p.id = c.plan_id where c.id = tenant;
  select jsonb_build_object(
    'company', (select to_jsonb(c) from companies c where c.id = tenant),
    'settings', (select jsonb_build_object('legal_name', legal_name, 'city', city, 'phone', phone, 'email', email, 'ice', ice) from company_settings where company_id = tenant),
    'users', (select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'role', p.role, 'active', p.active, 'email', p.email, 'last_sign_in_at', u.last_sign_in_at) order by p.role), '[]') from profiles p left join auth.users u on u.id = p.id where p.company_id = tenant),
    'vehicles', (select count(*) from vehicles where company_id = tenant),
    'missions_30d', (select count(*) from missions where company_id = tenant and created_at > now() - interval '30 days'),
    'invoiced_30d', (select coalesce(sum(amount_ht), 0) from invoices where company_id = tenant and issued_at > current_date - 30),
    'weekly_missions', (select coalesce(jsonb_agg(n order by w), '[]') from (
        select g.w, (select count(*) from missions m where m.company_id = tenant and m.created_at >= now() - (g.w + 1) * interval '7 days' and m.created_at < now() - g.w * interval '7 days') n
        from generate_series(7, 0, -1) g(w)) x),
    'deals', (select count(*) from freight_deals d join freight_posts p on p.id = d.post_id where d.status = 'accepted' and (p.company_id = tenant or d.from_company_id = tenant)),
    'open_tickets', (select count(*) from support_tickets where company_id = tenant and status <> 'closed'),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('created_at', created_at, 'amount', amount, 'currency', currency, 'provider', provider, 'status', status) order by created_at desc), '[]') from (select * from payments where company_id = tenant order by created_at desc limit 12) p),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('body', body, 'created_at', created_at) order by created_at desc), '[]') from tenant_notes where company_id = tenant),
    'active_days_30d', act, 'last_seen', last_seen, 'nps', nps, 'vehicle_usage', used,
    -- Score de santé : activité (40) + statut (25) + usage de l'offre (15) + satisfaction (20)
    'health', least(100, round(coalesce(act, 0) / 30.0 * 40
        + case v_status when 'active' then 25 when 'trial' then 18 when 'past_due' then 5 else 0 end
        + least(coalesce(used, 0), 1) * 15 + coalesce(nps, 7) * 2))
  ) into r;
  return r;
end $$;

-- Propriétaires inactifs (pour l'automatisation « inactive »), réservé aux fonctions serveur
create or replace function inactive_owners(days integer) returns table (company_id uuid, user_id uuid, email text, full_name text, locale text)
language sql stable security definer set search_path = public, auth as $$
  select p.company_id, p.id, coalesce(p.email, u.email), p.full_name, p.locale
  from profiles p join auth.users u on u.id = p.id join companies c on c.id = p.company_id
  where p.role = 'owner' and p.active and c.status in ('trial','active') and u.last_sign_in_at < now() - make_interval(days => days)
$$;
revoke execute on function inactive_owners(integer) from public, anon, authenticated;

alter table automation_workflows enable row level security;
alter table email_templates enable row level security;
alter table outbox enable row level security;
alter table message_log enable row level security;
create policy "admin" on automation_workflows for all using (is_platform_admin()) with check (is_platform_admin());
create policy "admin" on email_templates for all using (is_platform_admin()) with check (is_platform_admin());
create policy "admin" on message_log for select using (is_platform_admin());
create policy "admin" on outbox for select using (is_platform_admin());
