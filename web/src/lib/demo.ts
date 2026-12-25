// Client Supabase factice pour vérifier l'affichage (VITE_DEMO=1, jamais en production).
const today = new Date()
const d = (days: number) => new Date(today.getTime() + days * 864e5).toISOString()
const day = (days: number) => d(days).slice(0, 10)
const id = (p: string, n: number) => `${p}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const C = id('c', 1)
const cities: [string, number, number][] = [['Casablanca', 33.57, -7.59], ['Tanger', 35.76, -5.83], ['Marrakech', 31.63, -8.0], ['Agadir', 30.42, -9.6], ['Fès', 34.03, -5.0], ['Oujda', 34.68, -1.91], ['Rabat', 34.02, -6.84], ['Laâyoune', 27.15, -13.2]]
const clients = ['Cosumar SA', 'Lesieur Cristal', 'Centrale Danone', 'OCP Logistique', 'Marjane Holding', 'Sotrafer'].map((name, i) => ({ id: id('a', i), company_id: C, name, ice: `0015${i}2345000078`, phone: '+212 522 00 00 0' + i, email: `compta@${name.split(' ')[0].toLowerCase()}.ma`, contact_name: 'Mme Alaoui', city: cities[i][0], payment_terms_days: 30, reminders_enabled: i % 2 === 0, reminder_channel: 'email', language: 'fr', created_at: d(-i) }))
const vehicles = ['12345-A-6', '45871-B-1', '77120-D-19', '3321-H-48', '90012-A-26'].map((plate, i) => ({ id: id('b', i), company_id: C, plate, model: ['Volvo FH 500', 'Renault T 480', 'Mercedes Actros', 'DAF XF', 'Iveco S-Way'][i], kind: 'semi', odometer_km: 180000 + i * 23000, insurance_until: day(20 + i * 40), inspection_until: day(-5 + i * 60), agrement_until: day(12 + i * 90), vignette_until: day(-2 + i * 45), status: (['on_trip', 'available', 'on_trip', 'maintenance', 'available'] as const)[i], fuel_norm_l100: 32, created_at: d(-i) }))
const drivers = ['Youssef Amrani', 'Hamid Benali', 'Karim Ziani', 'Said El Idrissi', 'Rachid Tazi'].map((full_name, i) => ({ id: id('e', i), company_id: C, full_name, phone: '+212 661 00 00 0' + i, license_category: 'EC', license_until: day(300), default_vehicle_id: vehicles[i].id, user_id: null, created_at: d(-i) }))
const statuses = ['en_route', 'planned', 'delivered', 'en_route', 'paused', 'delivered', 'planned', 'cancelled'] as const
const missions = statuses.map((status, i) => {
  const o = cities[i % 8], t = cities[(i + 3) % 8]
  return { id: id('f', i), company_id: C, ref: `M-2026-${String(120 + i).padStart(4, '0')}`, client_id: clients[i % 6].id, clients: { name: clients[i % 6].name }, origin: o[0], destination: t[0], origin_lat: o[1], origin_lng: o[2], dest_lat: t[1], dest_lng: t[2], cargo: ['Sucre en sacs', 'Huile alimentaire', 'Produits laitiers', 'Engrais', 'Palettes mixtes'][i % 5], quantity: `${18 + i} t`, quantity_value: [18, 2, 450, 40, 1200][i % 5], quantity_unit: ['t', 'container', 'box', 'piece', 'kg'][i % 5], vehicle_id: vehicles[i % 5].id, vehicles: { plate: vehicles[i % 5].plate }, driver_id: drivers[i % 5].id, drivers: { full_name: drivers[i % 5].full_name }, subcontractor_id: null, subcontract_amount: null, price: 4200 + i * 850, planned_at: d(i - 3), status, started_at: ['planned', 'cancelled'].includes(status) ? null : d(-1.3 - i * 0.1), delivered_at: status === 'delivered' ? d(-1 + i * 0.05) : null, created_at: d(-i) }
})
const positions = [0, 2, 3].map((i, k) => ({ vehicle_id: vehicles[i].id, driver_id: drivers[i].id, mission_id: missions[[0, 3, 4][k]].id, lat: [33.9, 32.4, 34.3][k], lng: [-6.9, -7.9, -4.2][k], speed_kmh: [78, 64, 0][k], heading: 40, recorded_at: d(-0.001 * (k + 1)) }))
const invoices = [0, 1, 2, 3, 4].map((i) => ({ id: id('9', i), company_id: C, number: `F-2026-${String(41 + i).padStart(4, '0')}`, client_id: clients[i].id, clients: { name: clients[i].name, email: clients[i].email }, amount_ht: 12000 + i * 3100, amount_ttc: Math.round((12000 + i * 3100) * 1.14), due_at: day(-10 + i * 8), status: (['overdue', 'sent', 'paid', 'sent', 'draft'] as const)[i], issued_at: day(-30 + i * 5), pay_token: 'demo' + i, created_at: d(-i) }))
const vouchers = [0, 1, 2, 3, 4, 5].map((i) => ({ id: id('8', i), company_id: C, vehicle_id: vehicles[i % 5].id, vehicles: { plate: vehicles[i % 5].plate }, liters: 320 + i * 15, price_per_liter: 11.9, odometer_km: 180000 + i * 900, filled_at: d(-i * 2), ref: `BG-${880 + i}`, station: ['Afriquia Ain Sebaa', 'Total Bouskoura', 'Shell Tit Mellil'][i % 3], created_at: d(-i) }))
const subs = ['Trans Atlas SARL', 'Sahara Fret'].map((name, i) => ({ id: id('7', i), company_id: C, name, phone: '+212 600 11 22 3' + i, ice: '00177889900007' + i, created_at: d(-i) }))
const orders = [0, 1].map((i) => ({ id: id('6', i), company_id: C, ref: `OT-${50 + i}`, subcontractor_id: subs[i].id, subcontractors: { name: subs[i].name }, origin: cities[i][0], destination: cities[i + 4][0], amount: 5200 + i * 900, status: i ? 'paid' : 'to_pay', created_at: d(-i) }))
const settings = { company_id: C, legal_name: 'Transports Nour SARL', legal_form: 'SARL', ice: '001234567000089', rc: 'RC 45678 Casablanca', if_number: '40123456', patente: '35501234', cnss: '9876543', address: '45 Bd Zerktouni', city: 'Casablanca', phone: '+212 522 12 34 56', email: 'contact@transportsnour.ma', invoice_prefix: 'F-2026-', invoice_next: 46, vat_transport: 14, vat_other: 20, payment_terms_days: 30, bank_name: 'Attijariwafa bank', rib: '007 780 0001234567890123 45', invoice_footer: '', currency: 'MAD', fuel_price: 11.9, price_per_km: 9.5, min_price: 1500, toll_per_km: 0.45, driver_daily_allowance: 150, overtime_rate: 40, waiting_rate_hour: 120, default_fuel_l100: 32, addon_market: true, addon_optim: true, reminder_before_days: 3, reminder_on_due: true, reminder_after_days: [3, 10, 20] }
const company = { id: C, name: 'Transports Nour', country: 'MA', currency: 'MAD', gateway: 'cmi', plan_id: 'pro', status: 'trial', trial_ends_at: day(10), created_at: d(-20) }
const tenants = ['Transports Nour', 'Atlas Fret', 'Sahara Logistique', 'Rif Transport', 'Souss Cargo', 'Oriental Trucks'].map((name, i) => ({ id: id('5', i), name, country: 'MA', currency: 'MAD', gateway: 'cmi', plan_id: ['pro', 'starter', 'enterprise', 'starter', 'pro', 'starter'][i], status: ['trial', 'active', 'active', 'past_due', 'active', 'suspended'][i], trial_ends_at: day(10), vehicles: 5 + i * 4, users: 2 + i, created_at: d(-30 * i) }))
const tables: Record<string, unknown[]> = {
  companies: [company], company_settings: [settings], profiles: [{ id: 'u1', company_id: C, full_name: 'Nour B.', email: 'nour@transportsnour.ma', role: localStorage.getItem('demo-role') ?? 'owner', active: true, locale: 'fr', created_at: d(-20) }, { id: 'u2', company_id: C, full_name: 'Amine Operateur', email: 'amine@transportsnour.ma', role: 'operator', active: true, locale: 'fr', created_at: d(-10) }],
  clients, vehicles, drivers, missions, vehicle_positions: positions, invoices, fuel_vouchers: vouchers, subcontractors: subs, transport_orders: orders,
  deletion_requests: [{ id: 'dr1', company_id: C, table_name: 'vehicles', row_id: vehicles[3].id, label: vehicles[3].plate, reason: 'Véhicule vendu', status: 'pending', requested_by: 'u2', profiles: { full_name: 'Amine Operateur' }, created_at: d(-1) }],
  freight_posts: [0, 1, 2].map((i) => ({ id: 'fp' + i, company_id: id('5', i + 1), type: i % 2 ? 'offer' : 'request', company_name: tenants[i + 1].name, ready_date: day(i + 1), capacity: `${20 + i} t`, note: 'Chargement le matin', origin: cities[i][0], destination: cities[i + 2][0], vehicle_kind: 'truck', price: 6000 + i * 700, status: 'open', companies: { name: tenants[i + 1].name }, created_at: d(-i) })),
  freight_deals: [], plans: [{ id: 'starter', name: 'Starter', price_mad: 490, price_eur: 49, price_usd: 55, vehicle_limit: 5, user_limit: 3, features: ['live', 'fleet', 'fuel'], sort: 1 }, { id: 'pro', name: 'Pro', price_mad: 1490, price_eur: 149, price_usd: 165, vehicle_limit: 25, user_limit: 10, features: ['live', 'fleet', 'fuel'], sort: 2 }, { id: 'enterprise', name: 'Enterprise', price_mad: 4900, price_eur: 490, price_usd: 540, vehicle_limit: null, user_limit: null, features: ['live', 'fleet', 'fuel'], sort: 3 }],
  payments: [0, 1, 2, 3].map((i) => ({ id: 'p' + i, company_id: id('5', i), amount: [1490, 490, 4900, 490][i], currency: 'MAD', provider: 'cmi', purpose: 'subscription', status: i === 3 ? 'failed' : 'paid', created_at: d(-i * 3), companies: { name: tenants[i].name } })),
  platform_invoices: [{ id: 'pi1', company_id: C, number: 'TUFU-2026-12-c00000', period_start: day(-24), period_end: day(6), amount: 1490, currency: 'MAD', status: 'open', due_at: day(4), lines: [{ kind: 'plan_change', from: 'starter', to: 'pro', amount: 1000 }], created_at: d(-1) }], support_tickets: [{ id: 't1', company_id: C, subject: 'Export des factures en PDF', status: 'open', priority: 'normal', created_at: d(-1), companies: { name: 'Transports Nour' } }], ticket_messages: [],
  announcements: [], audit_log: [], dev_tasks: [], agent_proposals: [], platform_settings: [{ id: 1, commission_pct: 3, grace_days: 7, suspend_days: 30 }],
  automation_workflows: ['welcome', 'trial_ending', 'payment_paid', 'payment_failed', 'nps', 'inactive', 'invoice_reminder'].map((key, i) => ({ key, enabled: i !== 5, steps: [[0, 1, 3, 7], [-3, 0], [0], [0, 3, 7], [30, 120], [14], [-3, 0, 3, 10, 20]][i], channel: i === 4 ? 'in_app' : 'email' })),
  email_templates: ['fr', 'ar', 'en', 'es'].map((lang) => ({ workflow: 'welcome', lang, subject: 'Bienvenue sur TUFU', body: 'Bonjour {{name}}, votre essai commence.' })),
  message_log: [], leads: [{ id: 'l1', company_name: 'Tanger Med Trucks', contact_name: 'M. Fassi', city: 'Tanger', fleet_size: 30, source: 'salon', stage: 'demo' }, { id: 'l2', company_name: 'Doukkala Transport', city: 'El Jadida', fleet_size: 8, source: 'web', stage: 'new' }],
  tenant_notes: [], feedback: [{ id: 'fb1', company_id: id('5', 1), score: 9, comment: 'Très pratique', created_at: d(-2) }, { id: 'fb2', company_id: id('5', 3), score: 5, comment: 'Lent sur mobile', created_at: d(-1) }],
  notifications: ([
    ['mission_delivered', 'good', { ref: 'M-2026-0122', to: 'Agadir' }, '/missions'], ['deletion_requested', 'warn', { label: '3321-H-48' }, '/requests'],
    ['invoice_overdue', 'bad', { number: 'F-2026-0041', client: 'Cosumar SA', amount: 13680 }, '/billing'], ['mission_cancelled', 'bad', { ref: 'M-2026-0127', reason: 'Pesage erroné' }, '/missions'],
    ['paper_expired', 'bad', { plate: '12345-A-6', paper: 'inspection', date: day(-5) }, '/fleet'], ['deal_received', 'info', { company: 'Atlas Fret', from: 'Fès', to: 'Rabat', amount: 6200 }, '/market'], ['ticket_reply', 'info', { subject: 'Export des factures en PDF' }, '/support'],
  ] as const).map(([kind, tone, params, link], i) => ({ id: 'n' + i, scope: 'app', kind, tone, params, link, read_at: i > 3 ? d(-1) : null, created_at: d(-0.02 - i * i * 0.2) })).concat([['p_ticket_new', { company: 'Atlas Fret', subject: 'Export PDF' }], ['p_company_new', { company: 'Rif Transport' }]].map(([kind, params], i) => ({ id: 'np' + i, scope: 'platform', kind, tone: 'info', params, link: '/admin', read_at: null, created_at: d(-0.1 - i) })) as never),
  plan_changes: [{ id: 'pc1', company_id: id('5', 1), from_plan: 'starter', to_plan: 'pro', timing: 'now', status: 'pending', note: 'Nous ajoutons 4 camions en janvier', admin_note: null, effective_on: null, amount: null, currency: null, created_at: d(-0.1) }, { id: 'pc2', company_id: id('5', 4), from_plan: 'pro', to_plan: 'starter', timing: 'next', status: 'applied', note: null, admin_note: null, effective_on: day(-20), amount: -1000, currency: 'MAD', created_at: d(-30) }],
  client_errors: [], incidents: [], reminder_log: [], mission_documents: [],
  client_orders: [0, 1, 2].map((i) => ({ id: 'o' + i, company_id: C, reference: ['PO-2026-4521', 'BK-77812', 'DOS-118'][i], label: ['Campagne sucre décembre', 'Export huile Tanger Med', 'Engrais Jorf'][i], client_id: clients[i].id, clients: { name: clients[i].name }, order_date: day(-i * 6), status: ['in_progress', 'open', 'done'][i], price: [48000, 21500, 9600][i], notes: ['Livraison quai 3, appeler M. Bennani avant arrivée', null, null][i], created_at: d(-i) })),
}
const rpcs: Record<string, unknown> = {
  admin_security_checks: [{ key: 'rls', state: 'ok', n: 0 }, { key: 'mfa', state: 'ok', n: 0 }, { key: 'cron', state: 'warn', n: 2 }, { key: 'messages', state: 'warn', n: 10 }, { key: 'queue', state: 'ok', n: 0 }, { key: 'errors', state: 'ok', n: 0 }],
  is_platform_admin: true, am_platform_admin: true,
  platform_metrics: { mrr: { MAD: 18450, EUR: 298 }, failed_payments: 1, marketplace_gmv: 86000, marketplace_commission: 2580, commission_pct: 3, mrr_mad: 18450, tenants: 6, active: 3, trial: 1, past_due: 1, suspended: 1, vehicles: 75, missions_30d: 1240, gmv_30d: 2450000, open_tickets: 1, market_volume_30d: 86000, commission_30d: 2580 },
  admin_tenants: tenants,
  admin_tenant_detail: { company: tenants[0], settings: { ...settings }, users: [{ name: 'Nour B.', role: 'owner', active: true, email: 'nour@transportsnour.ma', last_sign_in_at: d(-0.1) }], vehicles: 5, missions_30d: 48, invoiced_30d: 182000, weekly_missions: [8, 11, 9, 14, 12, 15, 10, 13], deals: 2, open_tickets: 1, payments: [], notes: [], active_days_30d: 21, last_seen: d(-0.1), nps: 9, vehicle_usage: 0.85, health: 82 },
  my_plan: { id: 'pro', name: 'Pro', status: 'active', features: ['live', 'fleet', 'fuel', 'billing', 'market'], vehicle_limit: 25, user_limit: 10 },
  plan_change_quote: { from: 'pro', to: 'enterprise', currency: 'MAD', difference: 3410, effect: 'invoice', next_date: day(7), vehicles: 5, users: 2, vehicle_limit: null, user_limit: null, fits: true },
  next_invoice_number: 'F-2026-0046',
}
function builder(table: string) {
  let rows = [...(tables[table] ?? [])] as Record<string, unknown>[]
  let single: 'one' | 'maybe' | null = null
  const api: Record<string, unknown> = {}
  const chain = () => new Proxy(api, { get: (_t, k: string) => {
    if (k === 'then') return (res: (v: unknown) => void) => res({ data: single ? rows[0] ?? null : rows, error: null, count: rows.length })
    if (k === 'eq') return (col: string, v: unknown) => { const f = rows.filter((r) => r[col] === undefined || r[col] === v); if (f.length) rows = f; return chain() }
    if (k === 'single') return () => { single = 'one'; return chain() }
    if (k === 'maybeSingle') return () => { single = 'maybe'; return chain() }
    if (k === 'limit') return (n: number) => { rows = rows.slice(0, n); return chain() }
    return () => chain()
  } })
  return chain()
}
const session = { user: { id: 'u1', email: 'nour@transportsnour.ma' }, access_token: 'demo' }
const ok = (data: unknown = null) => Promise.resolve({ data, error: null })
export const demoClient = {
  from: (t: string) => builder(t),
  rpc: (n: string) => ok(rpcs[n] ?? null),
  functions: { invoke: () => ok({ status: { cmi: { configured: true, mode: 'test', client_id: '600001234', gateway_url: 'https://testpayment.cmi.co.ma/fim/est3Dgate', callback_url: 'https://xx.supabase.co/functions/v1/payments-cmi-callback', signature: 'SHA-512 ver3' }, stripe: { configured: false, mode: 'test', webhook_secret_set: false, webhook_url: 'https://xx.supabase.co/functions/v1/payments-stripe-webhook', events: ['checkout.session.completed'] }, messaging: { email: true, whatsapp: false }, agent: { claude: true, github: true } } }) },
  channel: () => { const c = { on: () => c, subscribe: () => c }; return c },
  removeChannel: () => ok(),
  auth: {
    getSession: () => ok({ session }), getUser: () => ok({ user: session.user }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: () => ok(), signInWithPassword: () => ok(), signUp: () => ok(), refreshSession: () => ok(),
    mfa: { getAuthenticatorAssuranceLevel: () => ok({ currentLevel: 'aal2' }), listFactors: () => ok({ totp: [], all: [] }), enroll: () => ok(), challengeAndVerify: () => ok(), unenroll: () => ok() },
  },
}
