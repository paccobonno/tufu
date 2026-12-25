# TUFU — consignes pour Claude Code

TUFU est un SaaS de gestion transport multi-sociétés (Maroc d'abord, puis international).

## Structure
- `supabase/migrations/` : schéma Postgres. **Toute règle d'accès vit dans la RLS**, jamais seulement dans l'interface.
  - `0001_init.sql` : exploitation (missions, flotte, gasoil, factures, sous-traitance, bourse de fret, positions GPS).
  - `0002_platform.sql` : portail plateforme (offres, abonnements, paiements, support, audit, agent).
  - `0003_clients_automation_quality.sql` : clients et relances, automatisations, prospects, erreurs, incidents, NPS, 2FA admin.
  - `0004_scheduler.sql` : tâches planifiées (pg_cron + pg_net, secrets dans Vault). `0005_self_signup.sql` : inscription et création de société. `0006_admin_detection.sql` : `am_platform_admin()` (routage avant la 2FA). `0007_mission_documents.sql` : photos de documents par mission (bucket privé `mission-docs`). `0008_client_orders.sql` : ordres de transport clients (référence du client, liés aux missions et factures). `0009_order_price.sql` : prix sur l'ordre, repris par missions (avec client et note) et factures (reste à facturer). `0010_mission_exit_controls.sql` : types de sortie/contrôle d'une mission (sous scellés, pesage, scanner, convoi douanier). `0011_exit_sealed.sql` : « sous condition » renommé « sous scellés ». `0012_seal_cancel_card.sql` : n° de scellés obligatoire si « sous scellés », motif obligatoire si mission annulée, paiement par carte (interrupteur plateforme `card_payments` + module société `addon_payments`, vérifié par `online_payments_allowed()`). `0013_invoice_payment_method.sql` : moyen de paiement des factures (espèces, virement, chèque, effet ; carte posée automatiquement par un paiement en ligne). `0014_operator_invoices_readonly.sql` : factures en lecture seule pour l'opérateur (création, modification et demande de suppression réservées au propriétaire). `0015_quantity_papers_logo_invoices.sql` : quantité = nombre + unité (t, kg, box, piece, container ; texte `quantity` tenu à jour), agrément et vignette des véhicules, logo société (bucket privé `company-logos`), factures visibles par le propriétaire seul. `0016_notifications.sql` : cloche de notifications (une ligne par destinataire, filtrée par rôle ; triggers `notify_event()`, échéances `notify_daily_alerts()`). Nouveau type de notification = un appel `notify_company` / `notify_user` / `notify_platform` + une clé `nt.<kind>` dans les 4 langues. `0017_plan_changes.sql` : changement d'offre demandé par le propriétaire (`request_plan_change`), validé dans le portail (`decide_plan_change`), immédiat (différence du mois ajoutée à la facture, complément ou avoir) ou à la prochaine facturation (`apply_due_plan_changes`, tous les matins) ; fonctions et limites de l'offre appliquées (`has_feature`, `plan_room`, `PlanGate`), sauf pendant l'essai ; une société ne peut plus modifier elle-même son offre ou son statut.
  - Nouvelle évolution du schéma = **nouveau fichier** `000N_nom.sql`, ne jamais modifier une migration déjà déployée.
- `supabase/functions/` : fonctions serveur Deno (paiements CMI/Stripe, agent, facturation, automatisations, invitations).
- `web/` : back-office React + Vite + TypeScript (`npm run build` doit passer). Design 2027 : variables et bloc « Design TUFU 2027 » en fin de `src/styles.css` (bleu nuit, bleu vif, cartes blanches ; thème clair par défaut, sombre au choix), mêmes couleurs dans `mobile/src/theme.ts`. Les indicateurs du tableau de bord sont calculés sur les données réelles, jamais des chiffres d'exemple. Sous 1180 px, les tableaux `.stack` deviennent des fiches (libellé `data-l` au-dessus de la valeur) : toujours renseigner `data-l`. Vérifier chaque écran à 360, 390 et 720 px, en français et en arabe.
- `mobile/` : app chauffeur Expo (`npm run typecheck` doit passer). Icônes : `src/components/Icon.tsx` (mêmes tracés que le site, jamais d'emoji) ; logo : `src/components/Logo.tsx` ; icône de l'app et écran de démarrage : `mobile/assets/`.
- `vite build --mode demo` (dans web/) : données fictives (`src/lib/demo.ts`) pour vérifier l'affichage ; jamais dans le build de production.
- `scripts/deploy.mjs` + `DEPLOY.md` : mise en production (projet Supabase `gjxxiisnuryzkdbdkgbv`, site sur Cloudflare Pages). `.github/workflows/migrations.yml` applique les nouvelles migrations en production à chaque fusion dans `main` : elles doivent donc être sûres sur des données réelles.
- `supabase/config.toml` : fonctions appelées sans session (paiements, cron) en `verify_jwt = false` ; elles vérifient elles-mêmes l'accès.
- `shared/generate_locales.py` : **source unique des traductions** (fr, ar, en, es). Ajouter une clé ici : les JSON sont
  générés automatiquement par `npm run build` / `npm install` et ne sont pas versionnés. Ne jamais les éditer à la main.

## Règles
- 4 rôles : `owner` (tout), `operator` (ajoute/modifie, ne supprime pas : `deletion_requests`), `driver` (app mobile),
  administrateur plateforme (`platform_admins`, portail `/admin`, double authentification obligatoire).
- Chaque texte visible est traduit dans les 4 langues ; l'arabe s'affiche de droite à gauche.
- Aucune clé secrète dans le code ni dans le navigateur : variables d'environnement des fonctions Supabase.
- Paiements : CMI pour le dirham (signature SHA-512 « ver3 », callback qui répond `ACTION=POSTAUTH`), Stripe pour les autres devises.
  Toute nouvelle passerelle passe par `_shared/accounts.ts` (`keysFor`, `markPaid`, `markFailed`).
- Emails et WhatsApp : passer par la file `outbox` et `_shared/messaging.ts`, jamais d'envoi direct depuis l'interface.
- Les montants sont en `numeric` ; la TVA transport par défaut est 14 %.
- Ouvrir une pull request avec un résumé en français de ce qui change et comment le tester.
