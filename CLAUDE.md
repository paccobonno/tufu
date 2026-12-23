# TUFU — consignes pour Claude Code

TUFU est un SaaS de gestion transport multi-sociétés (Maroc d'abord, puis international).

## Structure
- `supabase/migrations/` : schéma Postgres. **Toute règle d'accès vit dans la RLS**, jamais seulement dans l'interface.
  - `0001_init.sql` : exploitation (missions, flotte, gasoil, factures, sous-traitance, bourse de fret, positions GPS).
  - `0002_platform.sql` : portail plateforme (offres, abonnements, paiements, support, audit, agent).
  - Nouvelle évolution du schéma = **nouveau fichier** `000N_nom.sql`, ne jamais modifier une migration déjà déployée.
- `supabase/functions/` : fonctions serveur Deno (paiements CMI/Stripe, agent, facturation, invitations).
- `web/` : back-office React + Vite + TypeScript (`npm run build` doit passer).
- `mobile/` : app chauffeur Expo (`npx tsc --noEmit` doit passer).
- `shared/generate_locales.py` : **source unique des traductions** (fr, ar, en, es). Ajouter une clé ici, régénérer
  (`python3 shared/generate_locales.py shared/locales && cd mobile && npm run locales`), ne jamais éditer les JSON à la main.

## Règles
- 4 rôles : `owner` (tout), `operator` (ajoute/modifie, ne supprime pas : `deletion_requests`), `driver` (app mobile),
  administrateur plateforme (`platform_admins`, portail `/admin`).
- Chaque texte visible est traduit dans les 4 langues ; l'arabe s'affiche de droite à gauche.
- Aucune clé secrète dans le code ni dans le navigateur : variables d'environnement des fonctions Supabase.
- Paiements : CMI pour le dirham (signature SHA-512 « ver3 », callback qui répond `ACTION=POSTAUTH`), Stripe pour les autres devises.
  Toute nouvelle passerelle passe par `_shared/accounts.ts` (`keysFor`, `markPaid`, `markFailed`).
- Les montants sont en `numeric` ; la TVA transport par défaut est 14 %.
- Ouvrir une pull request avec un résumé en français de ce qui change et comment le tester.
