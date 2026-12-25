#!/usr/bin/env node
// Déploiement de TUFU en production : base Supabase, fonctions serveur, tâches planifiées, site web (Cloudflare Pages).
// Usage (à la racine du dépôt) : node scripts/deploy.mjs
// Prérequis : Node.js 20+, Python 3, un compte Supabase et un compte Cloudflare (gratuit).
// Les connexions (Supabase, Cloudflare) et le mot de passe de la base se font dans votre terminal ou votre navigateur :
// ce script ne les voit jamais.
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { existsSync } from 'node:fs'

const REF = process.env.SUPABASE_PROJECT_REF || 'gjxxiisnuryzkdbdkgbv'
const PAGES_PROJECT = process.env.PAGES_PROJECT || 'tufu'
const SUPABASE_URL = `https://${REF}.supabase.co`
const win = process.platform === 'win32'
const rl = createInterface({ input: stdin, output: stdout })

const step = (n, title) => console.log(`\n\x1b[1m[${n}] ${title}\x1b[0m`)
function run(cmd, args, { cwd, env, capture = false, allowFail = false } = {}) {
  const r = spawnSync(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit', shell: win, encoding: 'utf8' })
  if (r.status !== 0 && !allowFail) { console.error(`\nÉchec : ${cmd} ${args.join(' ')}`); process.exit(1) }
  return { ok: r.status === 0, out: r.stdout ?? '' }
}
const sb = (args, opts) => run('npx', ['-y', 'supabase@latest', ...args], opts)
// Commandes de base de données : on vise toujours le projet en ligne (selon la version de l'outil : --remote ou --linked).
const sbRemote = (args, opts = {}) => {
  const r = sb([...args, '--remote'], { ...opts, allowFail: true })
  return r.ok ? r : sb([...args, '--linked'], opts)
}

step(1, 'Connexion à Supabase (une page s\'ouvre dans votre navigateur)')
sb(['login'])

if (existsSync('supabase/.temp/project-ref')) console.log(`\n[2] Projet ${REF} déjà lié : étape passée`)
else {
  step(2, `Liaison au projet ${REF} (le mot de passe de la base vous est demandé ici, il n'est pas affiché)`)
  sb(['link', '--project-ref', REF])
}

// --functions : seulement les fonctions serveur (la base est mise à jour par GitHub après chaque fusion).
if (process.argv.includes('--functions')) {
  step(3, 'Fonctions serveur')
  sb(['functions', 'deploy', '--project-ref', REF, '--use-api'])
  rl.close(); console.log('\nFonctions à jour.'); process.exit(0)
}

step(3, 'Base de données : nouvelles migrations')
// 0001 à 0005 ont déjà été exécutées depuis l'éditeur SQL : on les marque comme appliquées.
sbRemote(['migration', 'repair', '--status', 'applied', '0001', '0002', '0003', '0004', '0005'])
sbRemote(['db', 'push'])
// --db : seulement la base (nouvelles migrations), sans redéployer ni changer le secret des tâches.
if (process.argv.includes('--db')) { rl.close(); console.log('\nBase à jour.'); process.exit(0) }

step(4, 'Fonctions serveur (paiements, automatisations, agent, facturation)')
const cronSecret = randomBytes(32).toString('hex')
sb(['functions', 'deploy', '--project-ref', REF, '--use-api'])

// Le site est déjà relié à GitHub sur Cloudflare Pages (tufu.pages.dev, build automatique à chaque push).
// Ajoutez --web pour le publier depuis ce PC à la place.
let appUrl = process.env.APP_URL || 'https://tufu.pages.dev'
if (process.argv.includes('--web')) {
step(5, 'Site web : build et mise en ligne sur Cloudflare Pages')
const keys = sb(['projects', 'api-keys', '--project-ref', REF, '-o', 'json'], { capture: true })
let anon = ''
try { const list = JSON.parse(keys.out); anon = (list.find((k) => k.name === 'anon') ?? list.find((k) => /publishable/i.test(k.name ?? k.type ?? '')))?.api_key ?? '' } catch { /* lu plus bas */ }
if (!anon) anon = (await rl.question('Clé publique « anon » (Supabase > Project Settings > API Keys) : ')).trim()
run('npm', ['install', '--no-audit', '--no-fund'], { cwd: 'web' })
run('npm', ['run', 'build'], { cwd: 'web', env: { VITE_SUPABASE_URL: SUPABASE_URL, VITE_SUPABASE_ANON_KEY: anon, VITE_RELEASE: new Date().toISOString().slice(0, 10) } })
run('npx', ['-y', 'wrangler@latest', 'login'])
run('npx', ['-y', 'wrangler@latest', 'pages', 'project', 'create', PAGES_PROJECT, '--production-branch', 'main'], { allowFail: true })
run('npx', ['-y', 'wrangler@latest', 'pages', 'deploy', 'dist', '--project-name', PAGES_PROJECT, '--branch', 'main', '--commit-dirty=true'], { cwd: 'web' })
const def = `https://${PAGES_PROJECT}.pages.dev`
appUrl = ((await rl.question(`Adresse du site affichée par Cloudflare (Entrée pour ${def}) : `)).trim() || def).replace(/\/$/, '')
}

step(6, 'Secrets des fonctions : adresse du site et secret des tâches planifiées')
sb(['secrets', 'set', `APP_URL=${appUrl}`, `CRON_SECRET=${cronSecret}`, '--project-ref', REF])

step(7, 'Tâches planifiées (relances, emails, facturation)')
const setup = `select tufu_setup_scheduler('${SUPABASE_URL}', '${cronSecret}');`
const q = sbRemote(['db', 'query', setup], { allowFail: true })
if (!q.ok) {
  console.log('\nCollez cette ligne dans Supabase > SQL Editor puis cliquez sur Run (elle contient le secret des tâches, ne la partagez pas) :\n')
  console.log('   ' + setup + '\n')
}

rl.close()
console.log(`\n\x1b[1mTUFU est en ligne : ${appUrl}\x1b[0m
Il reste 3 réglages dans le tableau de bord Supabase :
  1. Authentication > URL Configuration : Site URL = ${appUrl} ; Redirect URLs : ${appUrl}/**
  2. Authentication > Multi-Factor : vérifier que « TOTP (App Authenticator) » est activé (obligatoire pour le portail).
  3. Créez votre compte sur ${appUrl}, puis dans SQL Editor :
       insert into platform_admins (user_id) select id from auth.users where email = 'VOTRE_EMAIL';
Ensuite, ajoutez les clés des services au fur et à mesure (supabase secrets set …) : voir DEPLOY.md.`)
