# TUFU — logiciel de gestion transport

Le projet contient trois parties :

| Dossier | Ce que c'est | Techno |
|---|---|---|
| `supabase/` | Base de données, sécurité multi-sociétés, temps réel, stockage des signatures | Supabase (Postgres) |
| `web/` | Back-office : tableau de bord, **suivi en direct**, missions, flotte, chauffeurs, gasoil, facturation, sous-traitance, rapports | React + Vite + Leaflet |
| `mobile/` | App chauffeur : mission du jour, **partage GPS en direct (même écran éteint)**, pause, signature client | Expo (React Native) |
| `shared/locales/` | Traductions FR / AR / EN / ES (une seule source pour le web et le mobile) | JSON |

## Les 3 accès

| Accès | Ce qu'il voit et fait |
|---|---|
| **Propriétaire** (compte principal) | Tout : exploitation, facturation, rapports, **Paramètres** et gestion de l'équipe |
| **Opérateur** | Ajoute et modifie : missions, flotte, bons gasoil, facturation, sous-traitance, bourse de fret. **Ne supprime pas** : il envoie une demande au propriétaire. Pas de rapports ni de paramètres |
| **Chauffeur** | L'app mobile uniquement : sa mission, son GPS, la signature du client |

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
- **Facturation** : TVA transport (14 % par défaut) et autres prestations, préfixes et numérotation des factures et devis, délai de paiement, pénalité de retard, banque, RIB, mentions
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
6. Déployez la fonction d'invitation : `npx supabase functions deploy invite-member` (avec la CLI Supabase liée au projet). Sans elle, le bouton « Inviter » de la page Paramètres ne marche pas.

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
Modifiez `shared/generate_locales.py`, puis lancez :
```bash
python3 shared/generate_locales.py shared/locales
cd mobile && npm run locales
```
Le web lit `shared/locales` directement. En arabe, l'interface passe en droite-à-gauche (le mobile redémarre une fois pour appliquer le sens).

## Ce qui reste à faire avant la production
- **Inscription d'une nouvelle société** : le premier propriétaire se crée aujourd'hui dans Supabase (seed). Il faudra un écran d'inscription en libre-service. Les membres suivants s'invitent depuis Paramètres.
- **Factures PDF** : génération et envoi des relances par email ou WhatsApp. Le bouton « Relancer » enregistre déjà la date, l'envoi réel se branche via une Edge Function.
- **Géocodage** : le web utilise Nominatim (OpenStreetMap) pour placer départ et arrivée. Pour un usage commercial, passez à un service payant (Google, Mapbox) ou à une liste de villes interne.
- **Tuiles de carte** : celles d'OpenStreetMap sont limitées pour un usage commercial intensif. Prévoyez MapTiler, Mapbox ou Stadia.
- **Historique des positions** : purgez ou archivez `position_history` après N jours (tâche planifiée `pg_cron`).
- **Saisie complète** : formulaires de création et d'édition pour véhicules, chauffeurs, clients, bons gasoil, factures et sous-traitants (aujourd'hui en lecture, sauf les missions).
