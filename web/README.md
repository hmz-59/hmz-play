# HMZ Pro — site (appli téléphone, page de réservation, serveur)

- `/app` : appli du chauffeur (à ajouter sur l'écran d'accueil de l'iPhone)
- `/r/<slug>` : page de réservation du client (QR code de la tablette, carte NFC)
- `/carte` : carte QR / NFC à imprimer
- `/api/*` : serveur commun au téléphone et à l'écran voiture HMZ Pro

## Mise en ligne sur Vercel
1. Vercel → Add New → Project → importer `hmz-59/hmz-play`, **Root Directory : `web`**.
2. Variables d'environnement : `DRIVER_PIN` (obligatoire), `DRIVER_NAME`, `DRIVER_SLUG`, `DRIVER_CAR`, `DRIVER_CITY`, `DRIVER_GOAL`,
   et pour les factures `DRIVER_LEGAL_NAME`, `DRIVER_SIRET`, `DRIVER_ADDRESS`, `DRIVER_VTC_CARD`.
3. Onglet Storage → ajouter une base **Upstash Redis** (gratuite) et la relier au projet : les données sont alors enregistrées.
   Sans base, le site tourne en « mode test » et oublie tout à chaque redémarrage.


## Comptes chauffeurs (depuis décembre 2026)

- Chaque chauffeur crée son compte sur `/connexion` (e-mail + mot de passe), puis complète son profil (entreprise, SIRET, carte VTC, EVTC, véhicules, tarifs).
- Variables Vercel nécessaires : **Upstash Redis** (ajoute l'intégration, elle crée `KV_REST_API_URL` et `KV_REST_API_TOKEN`) et **AUTH_SECRET** (une longue chaîne aléatoire, sert à signer les sessions).
- Sans Redis en production, l'inscription est bloquée (les comptes ne doivent jamais vivre en mémoire).
- `DRIVER_PIN` et les autres `DRIVER_*` ne servent plus.
- La voiture se relie avec le **code de liaison** affiché dans l'appli chauffeur (onglet Profil).


## Supabase (décembre 2026) — remplace Redis
1. Vercel → Storage → Create Database → Supabase (Europe), relié au projet : les clés sont ajoutées toutes seules.
2. Supabase → SQL Editor : exécuter dans l'ordre `supabase/migrations/0001_schema.sql`, `0002_profit.sql`, `0003_app.sql`.
3. Supabase → Authentication → URL Configuration : Site URL = l'adresse Vercel, et ajouter `<adresse>/auth/callback` aux Redirect URLs.
4. Redeploy sur Vercel.
