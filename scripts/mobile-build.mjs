#!/usr/bin/env node
// Construit l'app chauffeur Android (fichier APK à installer directement sur un téléphone) avec EAS, dans le cloud d'Expo.
// Usage (à la racine du dépôt) : node scripts/mobile-build.mjs
// Prérequis : avoir lancé une fois scripts/deploy.mjs (connexion Supabase) et un compte Expo gratuit (expo.dev).
import { spawnSync } from 'node:child_process'

const REF = process.env.SUPABASE_PROJECT_REF || 'gjxxiisnuryzkdbdkgbv'
const URL = `https://${REF}.supabase.co`
const win = process.platform === 'win32'
const step = (n, s) => console.log(`\n\x1b[1m[${n}] ${s}\x1b[0m`)
function run(cmd, args, { capture = false, allowFail = false, cwd = 'mobile' } = {}) {
  const r = spawnSync(cmd, args, { cwd, stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit', shell: win, encoding: 'utf8' })
  if (r.status !== 0 && !allowFail) { console.error(`\nÉchec : ${cmd} ${args.join(' ')}`); process.exit(1) }
  return { ok: r.status === 0, out: r.stdout ?? '' }
}
const eas = (args, o) => run('npx', ['-y', 'eas-cli@latest', ...args], o)

step(0, 'Installation des dépendances de l\'app (première fois : quelques minutes)')
run('npm', ['install', '--no-audit', '--no-fund'])

step(1, 'Clé publique du projet Supabase')
const keys = run('npx', ['-y', 'supabase@latest', 'projects', 'api-keys', '--project-ref', REF, '-o', 'json'], { capture: true, cwd: '.' })
let anon = ''
try { const list = JSON.parse(keys.out); anon = (list.find((k) => k.name === 'anon') ?? {}).api_key ?? '' } catch { /* vide */ }
if (!anon) { console.error('Clé « anon » introuvable : lancez d\'abord `npx.cmd supabase login`.'); process.exit(1) }
console.log('Clé publique trouvée.')

step(2, 'Connexion à Expo (créez un compte gratuit sur expo.dev si besoin)')
if (!eas(['whoami'], { allowFail: true }).ok) eas(['login'])

step(3, 'Projet Expo (créé une seule fois)')
eas(['init', '--non-interactive', '--force'], { allowFail: true }).ok || eas(['init'])

step(4, 'Variables publiques de l\'app (adresse et clé publique Supabase)')
for (const env of ['preview', 'production']) {
  eas(['env:create', '--environment', env, '--name', 'EXPO_PUBLIC_SUPABASE_URL', '--value', URL, '--visibility', 'plaintext', '--force', '--non-interactive'])
  eas(['env:create', '--environment', env, '--name', 'EXPO_PUBLIC_SUPABASE_ANON_KEY', '--value', anon, '--visibility', 'plaintext', '--force', '--non-interactive'])
}

step(5, 'Build Android (APK de test) dans le cloud Expo : 10 à 20 minutes')
eas(['build', '--platform', 'android', '--profile', 'preview', '--non-interactive', '--no-wait'])
console.log(`\nLe build est lancé. Suivez-le sur https://expo.dev (rubrique Builds).
À la fin, ouvrez le lien du build sur le téléphone Android (ou scannez le QR code) pour télécharger et installer l'APK.
Android demandera d'autoriser l'installation depuis le navigateur : acceptez pour ce fichier.`)
