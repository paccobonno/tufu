# TUFU — logiciel de gestion transport

Le projet contient trois parties :

| Dossier | Ce que c'est | Techno |
|---|---|---|
| `supabase/` | Base de données, sécurité multi-sociétés, temps réel, stockage des signatures | Supabase (Postgres) |
| `web/` | Back-office : tableau de bord, **suivi en direct**, missions, flotte, chauffeurs, gasoil, facturation, sous-traitance, rapports | React + Vite + Leaflet |
| `mobile/` | App chauffeur : mission du jour, **partage GPS en direct (même écran éteint)**, pause, signature client | Expo (React Native) |
| `shared/generate_locales.py` | Traductions FR / AR / EN / ES (une seule source pour le web et le mobile) | Python → JSON |

## Portail TUFU (administrateur de la plateforme)

Route `/admin`, réservée aux comptes listés dans `platform_admins` :
- **Vue d'ensemble** : revenu mensuel récurrent par devise, sociétés par statut, véhicules, paiements échoués, tickets, volume et commission de la bourse (`platform_metrics()`).
- **Sociétés clientes** : offre, passerelle, essai (+14 jours), suspension et réactivation (`admin_update_tenant()`, inscrit au journal).
- **Abonnements & paiements** : tous les paiements CMI et Stripe.
- **Offres** : prix en MAD, EUR et USD, limites de véhicules (autant de comptes chauffeur) et de comptes bureau, fonctions.
- **Bourse & commissions** : taux de commission (calculé automatiquement à chaque deal accepté) et modération des annonces.
- **Support & annonces** : réponses aux tickets des sociétés, annonces affichées sur leur tableau de bord.
- **Agent Claude** : voir plus bas.
- **Claude Code** : tâches de développement envoyées à GitHub.
- **Journal d'audit** : chaque action de l'administrateur, de l'agent ou du système.

Pour devenir administrateur : `insert into platform_admins (user_id) values ('<uuid du compte>');`

## Mise en ligne

Voir [DEPLOY.md](DEPLOY.md) : `node scripts/deploy.mjs` déploie la base, les fonctions, les tâches planifiées et le site.

## Inscription

Un visiteur crée son compte depuis la page de connexion (« Essai gratuit »), puis sa société : il en devient propriétaire, avec 14 jours d'essai sur l'offre Starter (`register_company`, migration 0005).

## Clients et relances automatiques

- **Page Clients** (propriétaire et opérateur) : contact, email, téléphone et WhatsApp, ICE, délai de paiement, langue des messages, canal des relances. La fiche de chaque client montre son encours, ses factures, ses relances envoyées et un bouton « Relancer maintenant ».
- **Règles** dans Paramètres > Relances clients : X jours avant l'échéance, le jour même, puis aux jours choisis après (par défaut 3, 10 et 20).
- **Envoi** : chaque matin, `automations-run?daily=1` envoie les relances du jour par email (Resend) et/ou WhatsApp (API WhatsApp Cloud, modèle approuvé), avec le lien de paiement `/pay/<jeton>` de la facture. Un index unique empêche d'envoyer deux fois la même relance.

## Automatisations (emails du cycle de vie)

Table `automation_workflows`, modèles dans `email_templates` (FR, AR, EN, ES, modifiables dans le portail) :

| Automatisation | Déclencheur | Étapes |
|---|---|---|
| Bienvenue | création de la société (trigger) | J0, J+1, J+3, J+7 |
| Fin d'essai | scan quotidien | J-3, J0 |
| Confirmation de paiement | paiement d'abonnement « payé » (trigger) | J0 |
| Paiement échoué | paiement « échoué » (trigger) | J0, J+3, J+7 (annulé si payé entre-temps) |
| Inactivité | aucune connexion depuis 14 jours | J+14 |
| Satisfaction (NPS) | dans l'app, 30 jours après l'ouverture, puis tous les 90 jours | note de 6 ou moins : ticket urgent automatique |

Les événements passent par la file `outbox`. En cas d'échec, l'envoi est réessayé 5 fois toutes les 15 minutes, et chaque envoi est inscrit dans `message_log`.
- **Planification (pg_cron ou cron externe)** : `automations-run` toutes les 5 minutes, et `automations-run?daily=1` chaque matin, avec l'en-tête `x-cron-secret`.

## Fiabilité, sécurité, satisfaction

- **Erreurs** : un composant intercepte les erreurs de l'interface, et toutes les erreurs du navigateur sont remontées dans `client_errors` (portail > Sécurité & fiabilité, regroupées par message).
- **Incidents** : déclaration et résolution dans le portail.
- **Satisfaction** : NPS dans l'app. Un détracteur obtient un ticket urgent automatique, rappelé sous 24 h avant qu'il publie un avis négatif. Un promoteur se voit proposer de laisser un avis sur le store.
- **Sécurité** : voir [SECURITY.md](SECURITY.md).

## Agent Claude et Claude Code

**Agent du portail** (`supabase/functions/admin-agent`). Il appelle l'API Claude avec des outils.
- **Lecture** : indicateurs, sociétés, paiements, tickets. L'agent lit librement.
- **Propositions** : modifier une société, répondre à un ticket, publier une annonce, créer une tâche de développement. Chaque proposition est enregistrée dans `agent_proposals` et **ne s'exécute qu'après le clic « Confirmer »** de l'administrateur. Elle est ensuite inscrite au journal (`actor_kind = 'agent'`).
- **Variables** : `ANTHROPIC_API_KEY`, optionnellement `ANTHROPIC_MODEL` (par défaut `claude-sonnet-5-5`).

**Claude Code sur GitHub** (`.github/workflows/claude.yml`, action `anthropics/claude-code-action@v1`) :
1. Une tâche de développement confirmée dans le portail crée une issue GitHub qui commence par `@claude`. Il faut pour cela les variables `GITHUB_REPO` (`proprietaire/depot`) et `GITHUB_TOKEN` (jeton personnel avec le droit « issues »). Une issue créée avec le jeton par défaut de GitHub Actions ne déclenche pas d'autre workflow, d'où le jeton personnel.
2. Le workflow lance Claude Code, qui lit `CLAUDE.md` (les règles du projet), code la modification et ouvre une pull request.
3. Le workflow `ci.yml` vérifie la pull request (build web, types mobile). Vous relisez et fusionnez.
4. Prérequis : secret `ANTHROPIC_API_KEY` dans Settings > Secrets du dépôt. La commande `/install-github-app` de Claude Code peut aussi tout installer.

## Paiements

| Usage | Passerelle | Fonctionnement |
|---|---|---|
| Abonnement TUFU au Maroc | **CMI** (dirham) | Page hébergée 3D Secure. Signature SHA-512 « ver3 » (`_shared/cmi.ts`, testée dans `supabase/tests/cmi_test.ts`). CMI notifie `payments-cmi-callback`, qui vérifie la signature et le montant, puis répond `ACTION=POSTAUTH`. |
| Abonnement à l'international | **Stripe** | Stripe Checkout. Le webhook signé arrive sur `payments-stripe-webhook`. |
| Factures d'une société payées par ses clients | CMI ou Stripe **de la société** | Lien public `/pay/<jeton>` sur chaque facture. Les identifiants marchands se saisissent dans Paramètres > Paiement en ligne et restent côté serveur (`payment_accounts`, aucune règle d'accès client). |

- Une facture en EUR ou USD passe toujours par Stripe : CMI encaisse en dirhams.
- **Facturation mensuelle** (`billing-run`, à planifier chaque jour avec l'en-tête `x-cron-secret`) : crée la facture du mois, passe la société en « impayé » après 7 jours, puis la suspend après 30 jours (délais réglables dans `platform_settings`).
- Une société suspendue perd l'accès à ses données dans la base elle-même. Seul le propriétaire voit la page Abonnement pour payer.
- Le paiement remet la société en « active » automatiquement.
- **Ajouter une passerelle** (PayPal, Paymob, Flutterwave pour l'Afrique…) : la brancher dans `_shared/accounts.ts` et `payments-checkout`.

**Variables des fonctions** : `RESEND_API_KEY`, `MAIL_FROM`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_REMINDER_TEMPLATE`, `APP_URL`, `CMI_CLIENT_ID`, `CMI_STORE_KEY`, `CMI_GATEWAY_URL` (par défaut l'URL de test CMI), `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `CRON_SECRET`, `ANTHROPIC_API_KEY`, `GITHUB_REPO`, `GITHUB_TOKEN`.

**URL à déclarer** :
- Chez CMI : le callback est envoyé automatiquement dans le formulaire.
- Chez Stripe : `https://<projet>.supabase.co/functions/v1/payments-stripe-webhook?account=platform` (ou `?account=<id société>` pour le compte d'une société), événements `checkout.session.*`.

**Avant la production** : faire valider l'intégration par CMI (recette sur leur environnement de test). Pour Stripe, la société qui encaisse doit être dans un pays couvert par Stripe. Pour l'international, une structure hors du Maroc est souvent nécessaire.

## Les 3 accès

| Accès | Ce qu'il voit et fait |
|---|---|
| **Propriétaire** (compte principal) | Tout : exploitation, facturation, rapports, **Paramètres** et gestion de l'équipe |
| **Opérateur** | Ajoute et modifie : missions, flotte, bons gasoil, facturation, sous-traitance, bourse de fret. **Ne supprime pas** : il envoie une demande au propriétaire. Pas de rapports ni de paramètres |
| **Chauffeur** | L'app mobile uniquement : sa mission, son GPS, la signature du client |
| **Administrateur TUFU** | Le portail `/admin` (voir plus haut) |

Ces règles sont appliquées dans la base elle-même (RLS) : un opérateur qui appellerait l'API directement ne verrait toujours pas les factures.

## Ajouter, modifier, supprimer

- **Flotte** : ajout et modification des véhicules. La fiche de chaque véhicule (`/fleet/:id`) regroupe ses **bons gasoil**, qu'on peut ajouter, modifier ou supprimer, sa consommation et l'historique de ses missions.
- **Gasoil** : consommation par véhicule (calculée depuis les relevés de compteur) et liste de tous les bons.
- **Facturation** : création (numéro réservé via `next_invoice_number()`), modification, « marquer payée », relance.
- **Sous-traitance** : ordres de transport (`transport_orders`) et fiche des sous-traitants.
- **Suppression** : seul le propriétaire supprime (règle `owner delete` dans la base). L'opérateur clique sur la corbeille et une **demande** part dans `deletion_requests`. Le propriétaire l'approuve ou la refuse dans « Demandes » (fonction `decide_deletion()`).

## Extensions

- **Bourse de fret** (`freight_posts`, `freight_deals`) : chaque société TUFU publie un camion disponible (retour à vide) ou une demande de transporteur. Les autres sociétés voient les annonces ouvertes et proposent un prix. Quand l'auteur accepte (`accept_deal()`), l'annonce se clôture, les autres propositions sont refusées et TUFU crée automatiquement un **ordre de transport**, si on cherchait un transporteur, ou une **mission**, si on proposait un camion. Les factures, la flotte et les clients restent privés à chaque société. Seuls l'annonce et le nom de la société sont partagés.
- **Optimisation** : suggestions calculées depuis les données (retours à vide avec les demandes de la bourse au départ de la même ville, surconsommation avec le montant en dirhams, factures en retard, documents à renouveler).
- Les deux s'activent ou se désactivent dans Paramètres > Extensions.

Pistes pour la suite : facture électronique, relances WhatsApp, boîtiers GPS, paie et primes des chauffeurs, maintenance préventive, portail client. On peut aussi monétiser la bourse avec une commission par deal accepté.

## Paramètres (propriétaire)

Page `/settings` du back-office, table `company_settings` (une ligne par société, créée automatiquement) :
- **Entreprise** : raison sociale, forme juridique, activité, ICE, RC, IF, patente, CNSS, adresse, contact
- **Facturation** : TVA transport (10 % par défaut) et autres prestations, préfixes et numérotation des factures et devis, délai de paiement, pénalité de retard, banque, RIB, mentions
- **Tarifs clients** : prix au km par type de véhicule, prix minimum, attente, suppléments nuit et week-end
- **Gasoil & dépenses** : prix du gasoil, seuil de surconsommation, AdBlue, péage moyen, indemnité chauffeur, entretien, pneus
- **Flotte & alertes** : délai d'alerte avant échéance, normes de consommation par type de véhicule
- **Équipe & accès** : liste des membres, changement d'accès, désactivation, invitation par email

Ces valeurs alimentent le reste de l'application. Le gasoil s'en sert pour le prix et la détection des surconsommations, la flotte pour les alertes d'échéance et la facturation pour la TVA et la numérotation (fonction `next_invoice_number()`). Dans une nouvelle mission, le bouton « Estimer le prix » calcule le prix conseillé, le coût et la marge (marge visible par le propriétaire seulement).

## Comment marche le suivi en direct

1. Le chauffeur appuie sur « Démarrer la mission » dans l'app.
2. L'app démarre une tâche GPS en arrière-plan (`mobile/src/location.ts`) : toutes les 5 s ou tous les 20 m, elle met à jour la ligne du véhicule dans `vehicle_positions` et ajoute un point toutes les 30 s dans `position_history`.
3. Supabase Realtime pousse chaque mise à jour au back-office (`web/src/lib/useLivePositions.ts`), qui déplace le marqueur sur la carte sans recharger la page.
4. Un véhicule sans nouvelle position depuis 2 minutes passe en « Signal perdu ».
5. À la livraison, le client signe sur l'écran. La signature part dans le stockage (bucket `signatures`), la mission passe en « Livrée » et le GPS s'arrête.

La sécurité (RLS) garantit qu'une société ne voit jamais les données d'une autre, et qu'un chauffeur n'écrit que sa propre position et l'avancement de ses missions. Il ne peut pas modifier un prix ni un client : un trigger SQL le bloque.

## Mise en route

### 1. Supabase
1. Créez un projet sur supabase.com.
2. Dans **SQL Editor**, exécutez `supabase/migrations/0001_init.sql`.
3. Dans **Authentication > Users**, créez un compte bureau et un compte par chauffeur.
4. Ouvrez `supabase/seed.sql`, remplacez `ADMIN_USER_ID` et `DRIVER1_USER_ID` par les UUID de ces comptes, puis exécutez-le pour avoir des données de démo.
5. Dans **Project Settings > API**, notez l'URL du projet et la clé `anon`.
6. Exécutez aussi `supabase/migrations/0002_platform.sql` puis `0003_clients_automation_quality.sql`.
7. Déployez les fonctions : `npx supabase functions deploy` (invitations, paiements, agent, facturation), puis renseignez leurs variables avec `npx supabase secrets set NOM=valeur`.

### 2. Back-office web
```bash
cd web
cp .env.example .env      # collez l'URL et la clé anon
npm install
npm run dev               # http://localhost:5173
```
Pour la mise en ligne : `npm run build`, puis déployez le dossier `web/dist` sur Vercel, Netlify ou votre hébergeur (Hostinger convient). Configurez la redirection de toutes les routes vers `index.html`.

### 3. App chauffeur
```bash
cd mobile
npm install
npx expo install --fix    # aligne les versions sur le SDK Expo
```
Dans `mobile/app.json`, renseignez `extra.supabaseUrl` et `extra.supabaseAnonKey`.

Le GPS en arrière-plan **ne marche pas dans Expo Go**. Il faut un build de développement :
```bash
npx expo run:android      # ou: npx expo run:ios (Mac + Xcode)
# ou dans le cloud :
npx eas build --profile development --platform android
```
Pour publier sur les stores : `npx eas build --platform all`, puis `npx eas submit`.
- **Google Play** demande une déclaration pour la localisation en arrière-plan (vidéo montrant l'usage). Le texte d'autorisation est déjà dans `app.json`.
- **iOS** : le mode « location » en arrière-plan est déclaré, et l'utilisateur doit choisir « Toujours autoriser ».

### Traductions
Modifiez `shared/generate_locales.py`. Les fichiers JSON sont générés automatiquement (`npm run dev`, `npm run build` côté web ; `npm install`, `npm start` côté mobile) et ne sont pas versionnés. Python 3 est nécessaire. En arabe, l'interface passe en droite-à-gauche (le mobile redémarre une fois pour appliquer le sens).

## Ce qui reste à faire avant la production
- **Inscription d'une nouvelle société** : le premier propriétaire se crée aujourd'hui dans Supabase (seed). Il faudra un écran d'inscription en libre-service. Les membres suivants s'invitent depuis Paramètres.
- **Factures PDF** : génération et envoi des relances par email ou WhatsApp. Le bouton « Relancer » enregistre déjà la date, l'envoi réel se branche via une Edge Function.
- **Géocodage** : le web utilise Nominatim (OpenStreetMap) pour placer départ et arrivée. Pour un usage commercial, passez à un service payant (Google, Mapbox) ou à une liste de villes interne.
- **Tuiles de carte** : celles d'OpenStreetMap sont limitées pour un usage commercial intensif. Prévoyez MapTiler, Mapbox ou Stadia.
- **Historique des positions** : purgez ou archivez `position_history` après N jours (tâche planifiée `pg_cron`).
- **Saisie complète** : formulaires de création et d'édition pour véhicules, chauffeurs, clients, bons gasoil, factures et sous-traitants (aujourd'hui en lecture, sauf les missions).
