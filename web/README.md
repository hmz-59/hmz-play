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
