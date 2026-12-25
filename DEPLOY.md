# Mettre TUFU en ligne

## En une commande (avec Claude Code ou à la main)

Dans un terminal, à la racine du dépôt :

```bash
node scripts/deploy.mjs
```

Le script fait tout, dans l'ordre, et s'arrête à la première erreur :

1. connexion à Supabase (page dans le navigateur) ;
2. liaison au projet `gjxxiisnuryzkdbdkgbv` : **le mot de passe de la base se tape dans le terminal**, jamais dans un chat ;
3. migrations : 0001 à 0005 sont déjà en place (le script les marque comme appliquées), les suivantes s'appliquent ;
4. déploiement des 9 fonctions serveur (sans Docker) ;
5. le site est déjà en ligne sur **https://tufu.pages.dev** (Cloudflare Pages relié au dépôt GitHub : chaque push sur `main` le reconstruit). `node scripts/deploy.mjs --web` le publie depuis votre PC si besoin ;
6. secrets `APP_URL` et `CRON_SECRET` (généré au hasard) ;
7. planification : automatisations toutes les 5 min, relances clients à 7 h, facturation à 6 h 30, purge des positions GPS de plus de 180 jours.

**Avec Claude Code**, ouvrez le dossier du dépôt et demandez :
> Exécute le déploiement décrit dans DEPLOY.md. Lance `node scripts/deploy.mjs` et laisse-moi taper moi-même les connexions et le mot de passe quand ils sont demandés.

## Après le script (5 minutes dans Supabase)

1. **Authentication > URL Configuration** : Site URL = l'adresse du site ; Redirect URLs = `https://<adresse>/**`.
2. **Authentication > Multi-Factor** : TOTP activé (le portail TUFU l'exige).
3. Créez votre compte sur le site, puis dans **SQL Editor** :
   ```sql
   insert into platform_admins (user_id) select id from auth.users where email = 'votre@email.ma';
   ```
   Déconnectez-vous et reconnectez-vous : le portail vous demandera d'activer la double authentification.
4. **Authentication > Emails > SMTP** : branchez Resend (sinon Supabase limite fortement les emails de confirmation).

## Clés des services (à ajouter quand les comptes sont ouverts)

```bash
npx supabase secrets set --project-ref gjxxiisnuryzkdbdkgbv \
  RESEND_API_KEY=... MAIL_FROM="TUFU <no-reply@tufu.ma>" \
  CMI_CLIENT_ID=... CMI_STORE_KEY=... CMI_GATEWAY_URL=https://testpayment.cmi.co.ma/fim/est3Dgate \
  WHATSAPP_TOKEN=... WHATSAPP_PHONE_ID=... WHATSAPP_REMINDER_TEMPLATE=invoice_reminder \
  ANTHROPIC_API_KEY=... GITHUB_TOKEN=... GITHUB_REPO=paccobonno/tufu
```

Stripe plus tard : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. Le portail (onglet **Passerelles**) affiche ce qui est branché et permet de tester.

## Mettre à jour après une modification

Nouvelle migration : appliquée automatiquement après chaque fusion dans `main` (`.github/workflows/migrations.yml`).
À régler une fois dans GitHub (Settings > Secrets and variables > Actions) : `SUPABASE_ACCESS_TOKEN` (créé sur supabase.com/dashboard/account/tokens) et `SUPABASE_DB_PASSWORD`.
Fonctions serveur modifiées : publiées automatiquement par le même workflow, une fois la base à jour (à la main en secours : `git pull` puis `node scripts/deploy.mjs --functions`).
Pour relancer à la main : onglet Actions > Migrations > Run workflow. Depuis votre PC : `git pull` puis `node scripts/deploy.mjs --db`.

```bash
npx supabase db push                      # nouvelles migrations
npx supabase functions deploy --use-api   # fonctions
cd web && npm run build && npx wrangler pages deploy dist --project-name tufu --branch main
```
(pour le build, définissez `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`, ou connectez le dépôt GitHub au projet Cloudflare Pages pour un déploiement automatique à chaque push.)

## App chauffeur Android (test)

```bash
node scripts/mobile-build.mjs
```
Récupère la clé publique Supabase, se connecte à Expo (compte gratuit), enregistre les variables publiques de l'app
et lance un build APK dans le cloud Expo (10 à 20 min). Le lien du build s'ouvre sur le téléphone pour installer l'app.
