# Sécurité de TUFU

## Signaler une faille
Écrivez à security@tufu.ma (sans publier d'issue). Réponse sous 72 h.

## Ce qui protège les données
- **Cloisonnement des sociétés** dans la base (RLS sur toutes les tables, migrations 0001 à 0003). Une société ne peut jamais lire les données d'une autre, même en appelant l'API directement.
- **Rôles** : propriétaire, opérateur (pas de suppression, pas de finances sensibles), chauffeur (app mobile uniquement), administrateur plateforme.
- **Double authentification obligatoire** pour le portail : `is_platform_admin()` exige une session `aal2` (TOTP).
- **Clés secrètes uniquement côté serveur** (`supabase secrets`). Les identifiants marchands des sociétés sont dans `payment_accounts`, table sans aucune règle d'accès client.
- **Paiements** : signature CMI SHA-512 vérifiée en temps constant, montant recontrôlé, webhooks Stripe signés. Les notifications en double sont ignorées.
- **Limitation de débit** sur le lien de paiement public et la remontée d'erreurs (`hit_rate_limit`).
- **En-têtes de sécurité** : CSP, HSTS, anti-iframe (`web/public/_headers`, `web/vercel.json`).
- **Journal d'audit** de toutes les actions sensibles (administrateur, agent Claude, système).
- **Agent Claude** : lecture seule, et chaque modification doit être confirmée par un humain.
- **Dépendances** surveillées par Dependabot. CI obligatoire sur chaque pull request.

## Avant le lancement
- [ ] Test d'intrusion externe
- [ ] Déclaration à la CNDP (loi 09-08 sur les données personnelles au Maroc)
- [ ] Offre Supabase avec sauvegardes à la minute près (PITR)
- [ ] Recette CMI et passage des clés en production
- [ ] Rotation des clés : CMI, Stripe, Resend, WhatsApp, Anthropic, GitHub
