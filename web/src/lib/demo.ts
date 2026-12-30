// Client Supabase factice : une société d'exemple, entièrement en mémoire dans le navigateur.
//  - `--mode demo` : contrôle de l'affichage par les développeurs (portail compris) ;
//  - `--mode tour` : démonstration publique sur /demo/ (voir vite.config.ts). Absent de l'application réelle ;
//  - `vite.driver.config.ts` : démonstration de l'app chauffeur sur /demo/chauffeur/ (données dans driver-demo/supabase.ts).
const TOUR = import.meta.env.MODE === 'tour'
const DRIVER = import.meta.env.MODE === 'chauffeur'
const ROLE = localStorage.getItem('demo-role') === 'operator' ? 'operator' : 'owner'
const today = new Date()
const d = (days: number) => new Date(today.getTime() + days * 864e5).toISOString()
const day = (days: number) => d(days).slice(0, 10)
const id = (p: string, n: number) => `${p}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const C = id('c', 1)
const cities: [string, number, number][] = [['Casablanca', 33.57, -7.59], ['Tanger', 35.76, -5.83], ['Marrakech', 31.63, -8.0], ['Agadir', 30.42, -9.6], ['Fès', 34.03, -5.0], ['Oujda', 34.68, -1.91], ['Rabat', 34.02, -6.84], ['Laâyoune', 27.15, -13.2]]
const clients = ['Sucrerie Al Baraka', 'Huiles du Souss', 'Laiterie des Cèdres', 'Engrais Chaouia', 'Hyper Distribution', 'Métaux du Rif'].map((name, i) => ({ id: id('a', i), company_id: C, name, ice: `0015${i}2345000078`, phone: '+212 522 00 00 0' + i, email: `compta${i + 1}@exemple.ma`, contact_name: 'Mme Alaoui', city: cities[i][0], payment_terms_days: 30, reminders_enabled: i % 2 === 0, reminder_channel: 'email', language: 'fr', created_at: d(-i) }))
const vehicles = ['12345-A-6', '45871-B-1', '77120-D-19', '3321-H-48', '90012-A-26'].map((plate, i) => ({ id: id('b', i), company_id: C, plate, model: ['Volvo FH 500', 'Renault T 480', 'Mercedes Actros', 'DAF XF', 'Iveco S-Way'][i], kind: 'semi', odometer_km: 180000 + i * 23000, insurance_until: day(20 + i * 40), inspection_until: day(-5 + i * 60), agrement_until: day(12 + i * 90), vignette_until: day(-2 + i * 45), status: (['on_trip', 'available', 'available', 'on_trip', 'on_trip'] as const)[i], fuel_norm_l100: 32, created_at: d(-i) }))
const drivers = ['Youssef Amrani', 'Hamid Benali', 'Karim Ziani', 'Said El Idrissi', 'Rachid Tazi'].map((full_name, i) => ({ id: id('e', i), company_id: C, full_name, phone: '+212 661 00 00 0' + i, license_category: 'EC', license_until: day(300), cin: `BK${41200 + i * 137}`, cin_until: day(900 + i * 200), medical_until: day([140, 12, 210, -4, 95][i]), pro_card_number: `CP-${7710 + i * 31}`, pro_card_until: day(400 + i * 60), default_vehicle_id: vehicles[i].id, user_id: null, created_at: d(-i) }))
const statuses = ['en_route', 'planned', 'delivered', 'en_route', 'paused', 'delivered', 'planned', 'cancelled'] as const
const missions = statuses.map((status, i) => {
  const o = cities[i % 8], t = cities[(i + 3) % 8]
  return { id: id('f', i), company_id: C, order_id: i < 2 ? 'o0' : null, ref: `M-2026-${String(120 + i).padStart(4, '0')}`, client_id: clients[i % 6].id, clients: { name: clients[i % 6].name }, origin: o[0], destination: t[0], origin_lat: o[1], origin_lng: o[2], dest_lat: t[1], dest_lng: t[2], cargo: ['Sucre en sacs', 'Huile alimentaire', 'Produits laitiers', 'Engrais', 'Palettes mixtes'][i % 5], quantity: `${18 + i} t`, quantity_value: [18, 2, 450, 40, 1200][i % 5], quantity_unit: ['t', 'container', 'box', 'piece', 'kg'][i % 5], vehicle_id: vehicles[i % 5].id, vehicles: { plate: vehicles[i % 5].plate }, driver_id: drivers[i % 5].id, drivers: { full_name: drivers[i % 5].full_name }, subcontractor_id: null, subcontract_amount: null, price: 4200 + i * 850, planned_at: d(i - 3), status, started_at: ['planned', 'cancelled'].includes(status) ? null : d(-1.3 - i * 0.1), delivered_at: status === 'delivered' ? d(-1 + i * 0.05) : null, created_at: d(-i) }
})
const positions = [0, 3, 4].map((i, k) => ({ vehicle_id: vehicles[i].id, driver_id: drivers[i].id, mission_id: missions[[0, 3, 4][k]].id, lat: [33.9, 32.4, 34.3][k], lng: [-6.9, -7.9, -4.2][k], speed_kmh: [78, 64, 0][k], heading: 40, recorded_at: d(-0.001 * (k + 1)) }))
const invoices = [0, 1, 2, 3, 4].map((i) => ({ id: id('9', i), company_id: C, order_id: null, number: `F-2026-${String(41 + i).padStart(4, '0')}`, client_id: clients[i].id, clients: { name: clients[i].name, email: clients[i].email }, amount_ht: 12000 + i * 3100, amount_ttc: Math.round((12000 + i * 3100) * 1.1), due_at: day(-10 + i * 8), status: (['overdue', 'sent', 'paid', 'sent', 'draft'] as const)[i], issued_at: day(-30 + i * 5), pay_token: 'demo' + i, created_at: d(-i) }))
// Une année d'activité, pour que les rapports aient de quoi comparer (tirage fixe : mêmes chiffres à chaque visite)
const roll = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x) }
const pastTrips = Array.from({ length: 235 }, (_, i) => {
  const ago = 7 + i * 1.62 + roll(i) * 2, a = Math.floor(roll(i + 100) * 8), o = cities[a], z = cities[(a + 1 + Math.floor(roll(i + 200) * 6)) % 8], v = Math.floor(roll(i + 300) ** 1.4 * 5), c = Math.floor(roll(i + 400) ** 1.7 * 6)
  const off = roll(i + 500) < 0.06, sub = !off && roll(i + 600) < 0.12, price = Math.round((2600 + roll(i + 700) * 6400) * (1.12 - ago / 2400) / 50) * 50, late = roll(i + 800) < 0.13 ? 1.3 : 0
  return { ...missions[0], order_id: null, id: id('d', i), ref: i < 119 ? `M-2026-${String(119 - i).padStart(4, '0')}` : `M-2025-${String(619 - i).padStart(4, '0')}`, client_id: clients[c].id, origin: o[0], destination: z[0], origin_lat: o[1], origin_lng: o[2], dest_lat: z[1], dest_lng: z[2], cargo: ['Sucre en sacs', 'Huile alimentaire', 'Produits laitiers', 'Engrais', 'Palettes mixtes'][c % 5], vehicle_id: sub ? null : vehicles[v].id, driver_id: sub ? null : drivers[v].id, subcontractor_id: sub ? id('7', i % 2) : null, subcontract_amount: sub ? Math.round(price * 0.82) : null, price, planned_at: d(-ago), status: off ? 'cancelled' : 'delivered', cancel_reason: off ? ['Client absent', 'Panne du véhicule', 'Marchandise pas prête'][i % 3] : null, started_at: off ? null : d(-ago + late), delivered_at: off ? null : d(-ago + late + 0.25 + roll(i + 900) * 0.6), created_at: d(-ago - 2) }
})
// Factures récentes : chacune détaille trois missions livrées avant sa date, pour leur montant exact
const billed = invoices.slice(0, 4).flatMap((v) => {
  const l = pastTrips.filter((m) => m.client_id === v.client_id && m.status === 'delivered' && m.planned_at < v.issued_at).slice(0, 3), ht = l.reduce((x, m) => x + m.price, 0)
  Object.assign(v, { amount_ht: ht, amount_ttc: Math.round(ht * 1.1 * 100) / 100 })
  return l.map((m) => ({ invoice_id: v.id, mission_id: m.id, missions: m, invoices: v }))
})
const vouchers = [0, 1, 2, 3, 4, 5].map((i) => ({ id: id('8', i), company_id: C, vehicle_id: vehicles[i % 5].id, vehicles: { plate: vehicles[i % 5].plate }, liters: 320 + i * 15, price_per_liter: 11.9, odometer_km: 180000 + i * 900, filled_at: d(-i * 2), ref: `BG-${880 + i}`, station: ['Station Ain Sebaa', 'Station Bouskoura', 'Station Tit Mellil'][i % 3], created_at: d(-i) }))
const stations = [['Station Ain Sebaa', '12 Bd Chefchaouni', 'Casablanca', '+212 522 35 10 20', 11.95], ['Station Bouskoura', 'Route de Bouskoura, km 9', 'Casablanca', '+212 522 59 40 11', 11.82], ['Station Tit Mellil', 'Route nationale 9', 'Tit Mellil', '+212 522 51 77 08', 11.9]].map(([name, address, city, phone, price_per_liter], i) => ({ id: id('4', i), company_id: C, name, address, city, phone, ice: '00231456700003' + i, price_per_liter, created_at: d(-60) }))
// Deux bons émis par la société
vouchers.slice(0, 2).forEach((v, i) => Object.assign(v, { issued: true, ref: `BG-${today.getFullYear()}-000${2 - i}`, station: stations[i].name, station_id: stations[i].id, driver_id: drivers[i].id, issued_by: 'Salma Bennis', with_signature: false, with_stamp: false }))
const subs = ['Trans Atlas SARL', 'Sahara Fret'].map((name, i) => ({ id: id('7', i), company_id: C, name, phone: '+212 600 11 22 3' + i, ice: '00177889900007' + i, if_number: `3310${i}45`, created_at: d(-i) }))
const orders = [0, 1].map((i) => ({ id: id('6', i), company_id: C, ref: `OT-${50 + i}`, subcontractor_id: subs[i].id, subcontractors: { name: subs[i].name }, origin: cities[i][0], destination: cities[i + 4][0], amount: 5200 + i * 900, status: i ? 'paid' : 'to_pay', created_at: d(-i) }))
const settings = { company_id: C, legal_name: 'Transports Exemple SARL', legal_form: 'SARL', ice: '001234567000089', rc: 'RC 45678 Casablanca', if_number: '40123456', patente: '35501234', cnss: '9876543', address: '45 Bd Zerktouni', city: 'Casablanca', phone: '+212 522 12 34 56', email: 'contact@exemple.ma', invoice_prefix: 'F-2026-', invoice_next: 46, voucher_next: 3, manager_name: 'Salma Bennis', operator_can_sign: true, stamp_path: null, signature_path: null, vat_transport: 10, vat_other: 20, payment_terms_days: 30, bank_name: 'Banque Exemple', rib: '007 780 0001234567890123 45', invoice_footer: '', currency: 'MAD', fuel_price: 11.9, price_per_km: 9.5, min_price: 1500, toll_per_km: 0.45, driver_daily_allowance: 150, overtime_rate: 40, waiting_rate_hour: 120, default_fuel_l100: 32, addon_payments: false, alert_days: 30, overconsumption_pct: 12, rate_truck: 9.5, rate_van: 6, rate_minibus: 5, rate_bus: 8, norm_truck: 32, norm_van: 12, norm_minibus: 13, norm_bus: 28, toll_per_100km: 45, maintenance_per_km: 0.6, tyres_per_km: 0.3, driver_allowance_day: 150, quote_prefix: 'D-', activity: 'marchandise', late_fee_pct: 0, adblue_price: 6, waiting_per_hour: 120, night_pct: 20, weekend_pct: 15, addon_market: true, addon_optim: true, reminder_before_days: 3, reminder_on_due: true, reminder_after_days: [3, 10, 20] }
const company = { id: C, name: 'Transports Exemple', country: 'MA', currency: 'MAD', gateway: 'cmi', plan_id: 'pro', status: TOUR ? 'active' : 'trial', trial_ends_at: day(10), pay_method: 'transfer', autopay: false, credit_balance: 0, created_at: d(-20) }
const tenants = ['Transports Exemple', 'Atlas Fret', 'Sahara Logistique', 'Rif Transport', 'Souss Cargo', 'Oriental Trucks'].map((name, i) => ({ id: id('5', i), name, country: 'MA', currency: 'MAD', gateway: 'cmi', plan_id: ['pro', 'starter', 'enterprise', 'starter', 'pro', 'starter'][i], status: ['trial', 'active', 'active', 'past_due', 'active', 'suspended'][i], trial_ends_at: day(10), vehicles: 5 + i * 4, users: 2 + i, created_at: d(-30 * i) }))
const pastFuel = Array.from({ length: 75 }, (_, i) => { const v = i % 5, n = Math.floor(i / 5); return { id: id('8', 100 + i), company_id: C, vehicle_id: vehicles[v].id, vehicles: { plate: vehicles[v].plate }, liters: Math.round(300 + roll(i + 50) * 90 + (v === 3 ? 95 : 0)), price_per_liter: Math.round((11.9 - n * 0.06) * 100) / 100, odometer_km: 178000 + v * 23000 - n * 1120, filled_at: d(-14 - n * 23 - v * 2), ref: `BG-${870 - i}`, station: ['Station Ain Sebaa', 'Station Bouskoura', 'Station Tit Mellil'][Math.floor(roll(i + 9) * 3)], created_at: d(-14 - n * 23) } })
const pastInvoices = Array.from({ length: 40 }, (_, i) => { const ago = 31 + i * 8.4, c = Math.floor(roll(i + 30) ** 1.7 * 6), ht = Math.round((16000 + roll(i + 40) * 28000) / 100) * 100; return { ...invoices[0], id: id('9', 100 + i), number: `F-2026-${String(40 - i).padStart(4, '0')}`, client_id: clients[c].id, clients: { name: clients[c].name, email: clients[c].email }, amount_ht: ht, amount_ttc: Math.round(ht * 110) / 100, issued_at: day(-ago), due_at: day(-ago + 30), status: i === 3 || i === 8 ? 'overdue' : 'paid', payment_method: i === 3 || i === 8 ? null : ['transfer', 'transfer', 'cheque', 'bill', 'cash'][i % 5], pay_token: 'demo' + (100 + i), created_at: d(-ago) } })
// Factures TUFU : trois mois d'historique, commissions de la bourse comprises
const month = (n: number) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + n, 1)).toISOString().slice(0, 10)
const monthEnd = (n: number) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + n + 1, 0)).toISOString().slice(0, 10)
const feeRows = ([['Atlas Fret', 'Fès', 'Rabat', 6200, 0], ['Souss Cargo', 'Agadir', 'Casablanca', 8450, 0], ['Rif Transport', 'Tanger', 'Fès', 5100, 1], ['Atlas Fret', 'Casablanca', 'Oujda', 9300, 2], ['Sahara Logistique', 'Marrakech', 'Laâyoune', 14750, 2]] as const).map(([counterpart, origin, destination, base, m], i) => ({ id: 'fee' + i, company_id: C, side: i % 2 ? 'responder' : 'publisher', counterpart, origin, destination, base, pct: 3, amount: base * 3 / 100, currency: 'MAD', invoice_id: 'pi' + m, waived_at: null, waive_reason: null, created_at: d(-m * 30 - 1 - i) }))
const bills = [0, 1, 2].map((m) => {
  const own = feeRows.filter((f) => f.invoice_id === 'pi' + m), lines: Record<string, unknown>[] = own.map((f) => ({ kind: 'commission', fee: f.id, label: `${f.origin} → ${f.destination}`, base: f.base, pct: 3, amount: f.amount }))
  return { id: 'pi' + m, company_id: C, number: `TUFU-${month(-m).slice(0, 7)}-c00000`, kind: 'subscription', plan_id: 'pro', period_start: month(-m), period_end: monthEnd(-m), amount: 1490 + own.reduce((s, f) => s + f.amount, 0), currency: 'MAD', status: m ? 'paid' : 'open', due_at: m ? month(-m) : day(4), paid_at: m ? month(-m) : null, lines, created_at: `${month(-m)}T07:00:00Z` }
})
const myPays = [1, 2].map((m) => ({ id: 'mp' + m, company_id: C, purpose: 'subscription', platform_invoice_id: 'pi' + m, provider: m === 1 ? 'transfer' : 'cmi', amount: bills[m].amount, currency: 'MAD', status: 'paid', provider_ref: m === 1 ? 'VIR 20418' : '26352', card_brand: m === 1 ? null : 'Visa', card_last4: m === 1 ? null : '4242', paid_on: month(-m), note: null, created_at: `${month(-m)}T09:30:00Z` }))
const tables: Record<string, unknown[]> = {
  companies: [company], company_settings: [settings], profiles: [{ id: 'u1', company_id: C, full_name: 'Salma Bennis', email: 'salma@exemple.ma', role: ROLE, active: true, locale: 'fr', created_at: d(-20) }, { id: 'u2', company_id: C, full_name: 'Amine Tahiri', email: 'amine@exemple.ma', role: 'operator', active: true, locale: 'fr', created_at: d(-10) }],
  clients, vehicles, drivers, missions: [...missions, ...pastTrips], vehicle_positions: positions, invoices: [...invoices, ...pastInvoices], fuel_vouchers: [...vouchers, ...pastFuel], subcontractors: subs, transport_orders: orders,
  invoice_missions: billed, fuel_stations: stations,
  deletion_requests: [{ id: 'dr1', company_id: C, table_name: 'vehicles', record_id: vehicles[2].id, label: vehicles[2].plate, reason: 'Véhicule vendu', status: 'pending', requested_by: 'u2', profiles: { full_name: 'Amine Tahiri' }, created_at: d(-1) }],
  freight_posts: [0, 1, 2].map((i) => ({ id: 'fp' + i, company_id: id('5', i + 1), type: i % 2 ? 'offer' : 'request', company_name: tenants[i + 1].name, ready_date: day(i + 1), capacity: `${20 + i} t`, note: 'Chargement le matin', origin: cities[i][0], destination: cities[i + 2][0], vehicle_kind: 'truck', price: 6000 + i * 700, status: 'open', companies: { name: tenants[i + 1].name }, created_at: d(-i) })),
  freight_deals: [], plans: [{ id: 'small', name: 'Petite flotte', price_mad: 249, price_eur: 25, price_usd: 27, vehicle_limit: 3, user_limit: 2, features: ['live', 'fleet', 'fuel', 'billing'], active: true, sort: 0 }, { id: 'starter', name: 'Starter', price_mad: 709, price_eur: 65, price_usd: 69, vehicle_limit: 5, user_limit: 3, features: ['live', 'fleet', 'fuel', 'billing'], active: true, sort: 1 }, { id: 'pro', name: 'Pro', price_mad: 1490, price_eur: 149, price_usd: 165, vehicle_limit: 20, user_limit: 10, features: ['live', 'fleet', 'fuel', 'billing', 'market', 'optim'], active: true, sort: 2 }, { id: 'enterprise', name: 'Entreprise', price_mad: 4900, price_eur: 490, price_usd: 540, vehicle_limit: null, user_limit: null, features: ['live', 'fleet', 'fuel', 'billing', 'market', 'optim', 'sla'], active: true, sort: 3 }],
  payments: [...myPays, ...[1, 2, 3].map((i) => ({ id: 'p' + i, company_id: id('5', i), amount: [1490, 490, 4900, 490][i], currency: 'MAD', provider: 'cmi', purpose: 'subscription', status: i === 3 ? 'failed' : 'paid', created_at: d(-i * 3), companies: { name: tenants[i].name } }))],
  platform_invoices: bills, platform_fees: feeRows, payment_methods: TOUR ? [] : [{ id: 'pm1', company_id: C, brand: 'visa', last4: '4242', exp_month: 8, exp_year: today.getFullYear() + 2, is_default: true, status: 'active', created_at: d(-40) }, { id: 'pm2', company_id: C, brand: 'mastercard', last4: '4444', exp_month: 1, exp_year: today.getFullYear(), is_default: false, status: 'active', created_at: d(-90) }], support_tickets: [{ id: 't1', company_id: C, subject: 'Export des factures en PDF', status: 'open', priority: 'normal', created_at: d(-1), companies: { name: 'Transports Exemple' } }], ticket_messages: [],
  announcements: [], audit_log: [], dev_tasks: [], agent_proposals: [], platform_settings: [{ id: 1, card_payments: false, legal: {}, bank: { holder: 'TUFU (exemple)', bank: 'Banque Exemple', rib: '000 000 0000000000000000 00' }, commission_pct: 3, grace_days: 7, suspend_days: 30 }],
  automation_workflows: ['welcome', 'trial_ending', 'payment_paid', 'payment_failed', 'nps', 'inactive', 'invoice_reminder'].map((key, i) => ({ key, enabled: i !== 5, steps: [[0, 1, 3, 7], [-3, 0], [0], [0, 3, 7], [30, 120], [14], [-3, 0, 3, 10, 20]][i], channel: i === 4 ? 'in_app' : 'email' })),
  email_templates: ['fr', 'ar', 'en', 'es'].map((lang) => ({ workflow: 'welcome', lang, subject: 'Bienvenue sur TUFU', body: 'Bonjour {{name}}, votre essai commence.' })),
  message_log: [], leads: [{ id: 'l1', company_name: 'Détroit Trucks', contact_name: 'M. Fassi', city: 'Tanger', fleet_size: 30, source: 'salon', stage: 'demo' }, { id: 'l2', company_name: 'Doukkala Transport', city: 'El Jadida', fleet_size: 8, source: 'web', stage: 'new' }],
  tenant_notes: [], feedback: [{ id: 'fb1', company_id: id('5', 1), score: 9, comment: 'Très pratique', created_at: d(-2) }, { id: 'fb2', company_id: id('5', 3), score: 5, comment: 'Lent sur mobile', created_at: d(-1) }],
  notifications: ([
    ['mission_delivered', 'good', { ref: 'M-2026-0122', to: 'Agadir' }, '/missions'], ['deletion_requested', 'warn', { label: '77120-D-19' }, '/requests'],
    ['invoice_overdue', 'bad', { number: 'F-2026-0041', client: 'Sucrerie Al Baraka', amount: 13680 }, '/billing'], ['mission_cancelled', 'bad', { ref: 'M-2026-0127', reason: 'Pesage erroné' }, '/missions'],
    ['paper_expired', 'bad', { plate: '12345-A-6', paper: 'inspection', date: day(-5) }, '/fleet'], ['deal_received', 'info', { company: 'Atlas Fret', from: 'Fès', to: 'Rabat', amount: 6200 }, '/market'], ['ticket_reply', 'info', { subject: 'Export des factures en PDF' }, '/support'],
  ] as const).map(([kind, tone, params, link], i) => ({ id: 'n' + i, scope: 'app', kind, tone, params, link, read_at: i > 3 ? d(-1) : null, created_at: d(-0.02 - i * i * 0.2) })).concat([['p_ticket_new', { company: 'Atlas Fret', subject: 'Export PDF' }], ['p_company_new', { company: 'Rif Transport' }]].map(([kind, params], i) => ({ id: 'np' + i, scope: 'platform', kind, tone: 'info', params, link: '/admin', read_at: null, created_at: d(-0.1 - i) })) as never),
  plan_changes: [{ id: 'pc1', company_id: id('5', 1), from_plan: 'starter', to_plan: 'pro', timing: 'now', status: 'pending', note: 'Nous ajoutons 4 camions en janvier', admin_note: null, effective_on: null, amount: null, currency: null, created_at: d(-0.1) }, { id: 'pc2', company_id: id('5', 4), from_plan: 'pro', to_plan: 'starter', timing: 'next', status: 'applied', note: null, admin_note: null, effective_on: day(-20), amount: -1000, currency: 'MAD', created_at: d(-30) }],
  client_errors: [], user_prefs: [], incidents: [], reminder_log: [], mission_documents: [],
  client_orders: [0, 1, 2].map((i) => ({ id: 'o' + i, company_id: C, reference: ['PO-2026-4521', 'BK-77812', 'DOS-118'][i], label: ['Campagne sucre décembre', 'Export huile, port de Tanger', 'Engrais El Jadida'][i], client_id: clients[i].id, clients: { name: clients[i].name }, order_date: day(-i * 6), status: ['in_progress', 'open', 'done'][i], price: [48000, 21500, 9600][i], notes: ['Livraison quai 3, appeler M. Bennani avant arrivée', null, null][i], created_at: d(-i) })),
}
const rpcs: Record<string, unknown> = {
  admin_security_checks: [{ key: 'rls', state: 'ok', n: 0 }, { key: 'mfa', state: 'ok', n: 0 }, { key: 'cron', state: 'warn', n: 2 }, { key: 'messages', state: 'warn', n: 10 }, { key: 'queue', state: 'ok', n: 0 }, { key: 'errors', state: 'ok', n: 0 }],
  is_platform_admin: !TOUR, am_platform_admin: !TOUR,
  platform_metrics: { mrr: { MAD: 18450, EUR: 298 }, failed_payments: 1, marketplace_gmv: 86000, marketplace_commission: 2580, commission_pct: 3, mrr_mad: 18450, tenants: 6, active: 3, trial: 1, past_due: 1, suspended: 1, vehicles: 75, missions_30d: 1240, gmv_30d: 2450000, open_tickets: 1, market_volume_30d: 86000, commission_30d: 2580 },
  admin_tenants: tenants,
  admin_tenant_detail: { company: tenants[0], settings: { ...settings }, users: [{ name: 'Salma Bennis', role: 'owner', active: true, email: 'salma@exemple.ma', last_sign_in_at: d(-0.1) }], vehicles: 5, missions_30d: 48, invoiced_30d: 182000, weekly_missions: [8, 11, 9, 14, 12, 15, 10, 13], deals: 2, open_tickets: 1, payments: [], notes: [], active_days_30d: 21, last_seen: d(-0.1), nps: 9, vehicle_usage: 0.85, health: 82 },
  my_plan: { id: 'pro', name: 'Pro', status: 'active', features: TOUR ? ['live', 'fleet', 'fuel', 'billing', 'market', 'optim'] : ['live', 'fleet', 'fuel', 'billing', 'market'], vehicle_limit: 20, user_limit: 10 },
  plan_change_quote: { from: 'pro', to: 'enterprise', currency: 'MAD', difference: 3410, effect: 'invoice', next_date: day(7), vehicles: 5, users: 2, drivers: 5, vehicle_limit: null, user_limit: null, fits: true },
  next_invoice_number: 'F-2026-0046',
}

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const T = tables as Record<string, Row[]>
const now = () => new Date().toISOString()
const err = (message: string) => ({ data: null, error: { message }, count: null })
const find = (t: string, i: unknown) => T[t]?.find((r) => r.id === i)

// ---------- Temps réel ----------
const subs2 = new Set<{ table: string; cb: (p: { new: Row }) => void }>()
const emit = (table: string, row: Row) => setTimeout(() => subs2.forEach((x) => { if (x.table === table) x.cb({ new: { ...row } }) }), 0)

// ---------- Règles de la base, reproduites pour la démonstration ----------
const DEFAULTS: Record<string, () => Row> = {
  missions: () => ({ status: 'planned', planned_at: now(), exit_controls: [], price: 0, subcontract_amount: null }),
  invoices: () => ({ status: 'draft', kind: 'invoice', issued_at: day(0), vat_rate: 10, amount_ht: 0 }),
  vehicles: () => ({ status: 'available', kind: 'truck', odometer_km: 0 }),
  fuel_vouchers: () => ({ filled_at: now() }), drivers: () => ({ user_id: null }),
  client_orders: () => ({ status: 'open', order_date: day(0), price: 0 }), transport_orders: () => ({ status: 'to_pay' }),
  freight_posts: () => ({ status: 'open', company_name: settings.legal_name, vehicle_kind: 'truck' }),
  freight_deals: () => ({ status: 'sent', from_company_id: C, from_company_name: settings.legal_name }),
  support_tickets: () => ({ status: 'open', priority: 'normal' }), ticket_messages: () => ({ is_staff: false }),
  deletion_requests: () => ({ status: 'pending', requested_by: 'u1' }),
}
/** Colonnes calculées et effets d'une écriture (comme les déclencheurs de la base). */
function touch(table: string, r: Row, old?: Row) {
  if (table === 'missions') {
    if (r.quantity_value != null) r.quantity = `${r.quantity_value} ${r.quantity_unit ?? ''}`.trim()
    if (r.status === 'en_route' && !r.started_at) r.started_at = now()
    if (r.status === 'delivered' && !r.delivered_at) r.delivered_at = now()
    for (const v of new Set([r.vehicle_id, old?.vehicle_id])) {
      const x = find('vehicles', v)
      if (x) x.status = T.missions.some((m) => m.vehicle_id === v && ['en_route', 'paused'].includes(m.status)) ? 'on_trip' : x.status === 'on_trip' ? 'available' : x.status
    }
  }
  if (table === 'invoices') {
    r.amount_ttc = Math.round(Number(r.amount_ht) * (100 + Number(r.vat_rate ?? 10))) / 100
    if (!old && r.number === `${settings.invoice_prefix}${String(settings.invoice_next).padStart(4, '0')}`) settings.invoice_next++
  }
  if (table === 'fuel_vouchers') {
    if (r.station_id) r.station = find('fuel_stations', r.station_id)?.name ?? r.station
    if (!old && r.issued) { r.ref = `BG-${String(r.filled_at).slice(0, 4)}-${String(settings.voucher_next++).padStart(4, '0')}`; r.issued_by = 'Salma Bennis' }
  }
  if (!old && table === 'freight_posts' && TOUR) setTimeout(() => offer(r), 6000)
}
/** Une société fictive répond à l'annonce du visiteur. */
function offer(p: Row) {
  if (!T.freight_posts.includes(p) || p.status !== 'open') return
  const deal = { id: crypto.randomUUID(), post_id: p.id, from_company_id: id('5', 1), from_company_name: 'Atlas Fret', price: Math.round((Number(p.price) || 5000) * 0.95), message: null, status: 'sent', created_at: now() }
  T.freight_deals.unshift(deal); emit('freight_deals', deal)
  const n = { id: crypto.randomUUID(), scope: 'app', kind: 'deal_received', tone: 'info', params: { company: 'Atlas Fret', from: p.origin, to: p.destination, amount: deal.price }, link: '/market', read_at: null, created_at: now() }
  T.notifications.unshift(n); emit('notifications', n)
}
const name = (t: string, i: unknown, k: string) => { const r = find(t, i); return r ? { [k]: r[k] } : null }
/** Relations demandées par les écrans, toujours à jour. */
function join(table: string, r: Row): Row {
  const o = { ...r }
  if (['missions', 'invoices', 'client_orders'].includes(table)) o.clients = find('clients', r.client_id) ? { ...find('clients', r.client_id) } : null
  if (['missions', 'invoices'].includes(table)) o.client_orders = name('client_orders', r.order_id, 'reference')
  if (table === 'support_tickets') o.companies = name('companies', r.company_id, 'name')
  if (table === 'support_tickets') o.ticket_messages = T.ticket_messages.filter((m) => m.ticket_id === r.id)
  return o
}

function builder(table: string) {
  let op: 'select' | 'insert' | 'update' | 'delete' = 'select', payload: Row | Row[] = {}
  let single: 'one' | 'maybe' | null = null, limit = Infinity, from = 0
  const tests: ((r: Row) => boolean)[] = [], sorts: [string, boolean][] = []
  const like = (v: unknown, p: string) => String(v ?? '').toLowerCase().includes(p.replace(/%/g, '').toLowerCase())
  const run = () => {
    const all = (T[table] ??= [])
    // Un opérateur ne voit pas les factures (même règle que la base)
    const seen = table === 'invoices' && ROLE === 'operator' ? [] : all
    if (op === 'insert') {
      const added = (Array.isArray(payload) ? payload : [payload]).map((x) => { const r: Row = { id: crypto.randomUUID(), company_id: C, created_at: now(), ...DEFAULTS[table]?.(), ...x }; all.unshift(r); touch(table, r); emit(table, r); return r })
      return out(added)
    }
    const hit = seen.filter((r) => tests.every((f) => f(r)))
    if (op === 'update') { hit.forEach((r) => { const old = { ...r }; Object.assign(r, payload); touch(table, r, old); emit(table, r) }); return out(hit) }
    if (op === 'delete') { T[table] = all.filter((r) => !hit.includes(r)); hit.forEach((r) => { if (table === 'missions') touch(table, { ...r, vehicle_id: null }, r); emit(table, r) }); return out(hit) }
    if (sorts.length) hit.sort((a, b) => { for (const [k, asc] of sorts) { const x = a[k] ?? '', y = b[k] ?? ''; if (x !== y) return (x < y ? -1 : 1) * (asc ? 1 : -1) } return 0 })
    return out(hit)
  }
  const out = (rows: Row[]) => {
    const list = rows.slice(from, from + limit).map((r) => join(table, r))
    return { data: single ? list[0] ?? null : list, error: null, count: rows.length }
  }
  const has = (k: string) => (T[table] ?? []).some((r) => k in r)
  const q: Record<string, unknown> = {
    select: () => q, insert: (p: Row | Row[]) => { op = 'insert'; payload = p; return q }, upsert: (p: Row | Row[], o?: { onConflict?: string }) => { op = 'insert'; payload = p; const k = o?.onConflict, x = Array.isArray(p) ? null : p; if (k && x) T[table] = (T[table] ?? []).filter((r) => r[k] !== x[k]); return q },
    update: (p: Row) => { op = 'update'; payload = p; return q }, delete: () => { op = 'delete'; return q },
    eq: (k: string, v: unknown) => { if (has(k)) tests.push((r) => r[k] === v); return q }, neq: (k: string, v: unknown) => { tests.push((r) => r[k] !== v); return q },
    in: (k: string, v: unknown[]) => { tests.push((r) => v.includes(r[k])); return q }, is: (k: string, v: unknown) => { tests.push((r) => (r[k] ?? null) === v); return q },
    not: (k: string, _o: string, v: unknown) => { tests.push((r) => (r[k] ?? null) !== v); return q },
    gte: (k: string, v: string) => { tests.push((r) => r[k] >= v); return q }, lte: (k: string, v: string) => { tests.push((r) => r[k] <= v); return q },
    ilike: (k: string, p: string) => { tests.push((r) => like(r[k], p)); return q },
    or: (e: string) => { const parts = e.split(',').map((x) => x.split('.')); tests.push((r) => parts.some(([k, , ...p]) => like(r[k], p.join('.')))); return q },
    order: (k: string, o?: { ascending?: boolean }) => { sorts.push([k, o?.ascending !== false]); return q },
    limit: (n: number) => { limit = n; return q }, range: (a: number, b: number) => { from = a; limit = b - a + 1; return q },
    single: () => { single = 'one'; return q }, maybeSingle: () => { single = 'maybe'; return q },
    then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => new Promise((ok) => ok(run())).then(res, rej),
  }
  return q
}

// ---------- Fonctions de la base ----------
/** Commission de la bourse : sur la facture en cours, sinon la prochaine (même règle que la migration 0022). */
function addFee(p: Row, deal: Row) {
  const f = { id: crypto.randomUUID(), company_id: C, side: 'publisher', counterpart: deal.from_company_name, origin: p.origin, destination: p.destination, base: deal.price, pct: 3, amount: Math.round(deal.price * 3) / 100, currency: 'MAD', invoice_id: null as string | null, waived_at: null, waive_reason: null, created_at: now() }
  const b = T.platform_invoices.find((x) => x.company_id === C && x.status === 'open' && !T.payments.some((y) => y.platform_invoice_id === x.id && y.status === 'pending'))
  if (b) { f.invoice_id = b.id; b.amount = Math.round((b.amount + f.amount) * 100) / 100; b.lines = [...b.lines, { kind: 'commission', fee: f.id, label: `${p.origin} → ${p.destination}`, base: f.base, pct: 3, amount: f.amount }] }
  T.platform_fees.unshift(f)
  const n = { id: crypto.randomUUID(), scope: 'app', kind: 'fee_added', tone: 'info', params: { from: p.origin, to: p.destination, amount: f.amount, currency: 'MAD' }, link: '/subscription?tab=fees', read_at: null, created_at: now() }
  T.notifications.unshift(n); emit('notifications', n)
}
const actions: Record<string, (a: Row) => unknown> = {
  set_invoice_missions: (a) => {
    const v = find('invoices', a.inv)
    T.invoice_missions = [...T.invoice_missions.filter((x) => x.invoice_id !== a.inv), ...(a.ids as string[]).map((m) => ({ invoice_id: a.inv, mission_id: m, missions: find('missions', m), invoices: v }))]
    return { data: null, error: null }
  },
  driver_context: () => ({ data: { company: settings.legal_name, phone: settings.phone, clients: Object.fromEntries(T.missions.map((m) => [m.id, find('clients', m.client_id)?.name]).filter(([, n]) => n)) }, error: null }),
  my_next_bill: () => {
    const l = T.platform_fees.filter((f) => f.company_id === C && !f.invoice_id && !f.waived_at), fees = l.reduce((s, f) => s + f.amount, 0)
    return { data: { date: month(1), currency: 'MAD', subscription: 1490, fees, count: l.length, credit: 0, total: 1490 + fees }, error: null }
  },
  declare_payment: (a) => {
    const b = find('platform_invoices', a.p_invoice)
    if (!b) return err('invalid_input')
    T.payments.unshift({ id: crypto.randomUUID(), company_id: C, purpose: 'subscription', platform_invoice_id: b.id, provider: a.p_method, amount: b.amount, currency: b.currency, status: 'pending', provider_ref: a.p_reference, card_last4: null, paid_on: a.p_paid_on, note: null, created_at: now() })
    return { data: null, error: null }
  },
  cancel_declared_payment: (a) => { T.payments = T.payments.filter((x) => x.id !== a.p_id); return { data: null, error: null } },
  decide_declared_payment: (a) => { const y = find('payments', a.p_id); if (!y) return err('request_not_found'); y.status = a.p_received ? 'paid' : 'failed'; y.note = a.p_note; const b = find('platform_invoices', y.platform_invoice_id); if (b && a.p_received) { b.status = 'paid'; b.paid_at = now() } return { data: null, error: null } },
  admin_record_payment: (a) => { const b = find('platform_invoices', a.p_invoice); if (b) { b.status = 'paid'; b.paid_at = now() } return { data: null, error: null } },
  admin_waive_fee: (a) => { const f = find('platform_fees', a.p_id); if (f) { f.waived_at = now(); f.waive_reason = a.p_reason } return { data: null, error: null } },
  mark_notifications_read: (a) => { T.notifications.forEach((n) => { if (n.scope === a.p_scope && (!a.p_ids || a.p_ids.includes(n.id))) n.read_at ??= now() }); return { data: null, error: null } },
  decide_deletion: (a) => {
    const r = find('deletion_requests', a.req)
    if (!r) return err('request_not_found')
    if (a.approve) T[r.table_name] = T[r.table_name].filter((x) => x.id !== r.record_id)
    r.status = a.approve ? 'approved' : 'rejected'
    return { data: null, error: null }
  },
  accept_deal: (a) => {
    const deal = find('freight_deals', a.deal), p = deal && find('freight_posts', deal.post_id)
    if (!deal || !p) return err('deal_locked')
    T.freight_deals.forEach((x) => { if (x.post_id === p.id) x.status = x === deal ? 'accepted' : 'declined' })
    p.status = 'closed'
    addFee(p, deal)
    if (p.type === 'request') {
      let sc = T.subcontractors.find((x) => x.name === deal.from_company_name)
      if (!sc) { sc = { id: crypto.randomUUID(), company_id: C, name: deal.from_company_name, phone: null, ice: null, created_at: now() }; T.subcontractors.unshift(sc) }
      T.transport_orders.unshift({ id: crypto.randomUUID(), company_id: C, ref: `OT-${60 + T.transport_orders.length}`, subcontractor_id: sc.id, origin: p.origin, destination: p.destination, amount: deal.price, status: 'to_pay', created_at: now() })
    } else {
      let cl = T.clients.find((x) => x.name === deal.from_company_name)
      if (!cl) { cl = { ...clients[0], id: crypto.randomUUID(), name: deal.from_company_name, email: null, phone: null, contact_name: null, created_at: now() }; T.clients.unshift(cl) }
      const m = { id: crypto.randomUUID(), company_id: C, created_at: now(), ...DEFAULTS.missions(), ref: `M-B${T.missions.length}`, client_id: cl.id, origin: p.origin, destination: p.destination, price: deal.price }
      T.missions.unshift(m); emit('missions', m)
    }
    return { data: null, error: null }
  },
}
for (const k of ['request_plan_change', 'cancel_plan_change', 'register_company']) actions[k] = () => err('demo_only')

// ---------- Camions qui roulent (accéléré, pour que le mouvement se voie) ----------
if (TOUR) {
  const at = new Map<string, number>([[missions[0].id, 0.3], [missions[3].id, 0.55], [missions[4].id, 0.4]])
  const move = () => {
    for (const m of T.missions) {
      if (!['en_route', 'paused'].includes(m.status) || !m.vehicle_id || m.origin_lat == null || m.dest_lat == null) continue
      let k = at.get(m.id) ?? 0.02
      if (m.status === 'en_route') { k += 0.0025; if (k > 0.96) k = 0.04 }
      at.set(m.id, k)
      const run = m.status === 'en_route', p: Row = { vehicle_id: m.vehicle_id, driver_id: m.driver_id, mission_id: m.id, lat: m.origin_lat + (m.dest_lat - m.origin_lat) * k, lng: m.origin_lng + (m.dest_lng - m.origin_lng) * k, speed_kmh: run ? Math.round(74 + Math.sin(Date.now() / 9000 + k * 50) * 9) : 0, heading: null, recorded_at: now() }
      const i = T.vehicle_positions.findIndex((x) => x.vehicle_id === m.vehicle_id)
      if (i < 0) T.vehicle_positions.push(p); else T.vehicle_positions[i] = p
      emit('vehicle_positions', p)
    }
  }
  move(); setInterval(move, 2000)
}

export const onlineAddress = false
/** Villes connues de la démonstration : pas d'appel à un service extérieur. */
export const demoGeocode = (q: string) => {
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  const more: [string, number, number][] = [['Kénitra', 34.26, -6.58], ['El Jadida', 33.25, -8.5], ['Safi', 32.3, -9.24], ['Essaouira', 31.51, -9.77], ['Meknès', 33.9, -5.55], ['Tétouan', 35.58, -5.37], ['Nador', 35.17, -2.93], ['Beni Mellal', 32.34, -6.35], ['Ouarzazate', 30.92, -6.9], ['Settat', 33, -7.62], ['Mohammedia', 33.69, -7.39], ['Dakhla', 23.7, -15.93], ['Errachidia', 31.93, -4.42]]
  const c = [...cities, ...more].find(([n]) => plain(n) === plain(q))
  return c ? { name: q, lat: c[1], lng: c[2] } : null
}

const session = { user: { id: 'u1', email: 'salma@exemple.ma' }, access_token: 'demo' }
const ok = (data: unknown = null) => Promise.resolve({ data, error: null })
const gateway = { status: { cmi: { configured: true, mode: 'test', client_id: '600001234', gateway_url: 'https://testpayment.cmi.co.ma/fim/est3Dgate', callback_url: 'https://xx.supabase.co/functions/v1/payments-cmi-callback', signature: 'SHA-512 ver3' }, stripe: { configured: false, mode: 'test', webhook_secret_set: false, webhook_url: 'https://xx.supabase.co/functions/v1/payments-stripe-webhook', events: ['checkout.session.completed'] }, messaging: { email: true, whatsapp: false }, agent: { claude: true, github: false } } }
// Fichiers gardés en mémoire, dans cette page seulement
const files = new Map<string, string>(), stamps = new Map<string, Blob>()
const dataUrl = (body: ArrayBuffer, type: string) => { let s = ''; for (const b of new Uint8Array(body)) s += String.fromCharCode(b); return `data:${type};base64,${btoa(s)}` }
/** Pour la démonstration chauffeur : données, écoute et envoi d'événements. */
export const demoTables = T
export const demoEmit = emit
export const demoOn = (table: string, f: (r: Row) => void) => { const x = { table, cb: (p: { new: Row }) => f(p.new) }; subs2.add(x); return () => { subs2.delete(x) } }
const blocked = () => Promise.resolve({ data: null, error: { message: 'demo_only' } })
export const demoClient = {
  from: (t: string) => builder(t),
  rpc: (n: string, a: Row = {}) => (actions[n] ? Promise.resolve(actions[n](a)) : ok(rpcs[n] ?? null)),
  functions: { invoke: (n?: string, o?: { method?: string }) => ok(n === 'payment-methods' && o?.method === 'GET' ? { card: !TOUR, save: !TOUR, provider: TOUR ? 'cmi' : 'stripe' } : TOUR ? { error: 'demo_only' } : gateway) },
  storage: { from: (bucket?: string) => ({
    // Cachet et signature : gardés dans la page, jamais envoyés
    upload: bucket === 'company-stamps' ? (path: string, body: Blob) => { stamps.set(path, body); return ok({ path }) } : DRIVER ? (path: string, body: ArrayBuffer, o?: { contentType?: string }) => { files.set(path, dataUrl(body, o?.contentType ?? 'image/jpeg')); return ok({ path }) } : blocked,
    put: (path: string, url: string) => { files.set(path, url) },
    remove: () => ok(), download: (path?: string) => ok(stamps.get(path ?? '') ?? null), createSignedUrl: () => ok(), createSignedUrls: (paths: string[]) => ok(paths.map((p) => ({ signedUrl: files.get(p) ?? null }))),
  }) },
  channel: () => {
    const mine: { table: string; cb: (p: { new: Row }) => void }[] = []
    const c = { on: (_e: string, f: { table: string }, cb: (p: { new: Row }) => void) => { mine.push({ table: f.table, cb }); return c }, subscribe: () => { mine.forEach((x) => subs2.add(x)); return c }, stop: () => mine.forEach((x) => subs2.delete(x)) }
    return c
  },
  removeChannel: (c?: { stop?: () => void }) => { c?.stop?.(); return ok() },
  auth: {
    getSession: () => ok({ session }), getUser: () => ok({ user: session.user }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: () => { if (TOUR || DRIVER) location.href = '/accueil'; return ok() }, updateUser: blocked,
    signInWithPassword: () => ok(), signUp: () => ok(), refreshSession: () => ok(),
    mfa: { getAuthenticatorAssuranceLevel: () => ok({ currentLevel: 'aal2' }), listFactors: () => ok({ totp: [], all: [] }), enroll: () => ok(), challengeAndVerify: () => ok(), unenroll: () => ok() },
  },
}
