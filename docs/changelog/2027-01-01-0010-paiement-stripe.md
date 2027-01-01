# 01/01/2027 : paiement de l'offre Pro avec Stripe (issue #503)

Le serveur sait vendre l'offre Pro avec Stripe Checkout et Managed Payments : Stripe est le vendeur officiel, facture le client et gère la TVA. **Rien n'est en vente** tant que les quatre variables `STRIPE_*` sont absentes, et aucun écran n'y mène encore (issue #504).

- **Routes** : `POST /api/billing/checkout` (`{ interval: 'month' | 'year' }`) et `POST /api/billing/portal` renvoient `{ url }`, l'adresse de la page Stripe à ouvrir ; `POST /api/billing/webhooks` reçoit les événements, avec une signature vérifiée sur le corps brut (ni session ni CSRF).
- **Erreurs** : `E_BILLING_UNAVAILABLE` (503), `E_BILLING_PROVIDER_FAILED` (502), `E_BILLING_ALREADY_SUBSCRIBED` (409), `E_BILLING_NO_CUSTOMER` (404), `E_BILLING_INVALID_SIGNATURE` (400).
- **Événements** : un événement signale seulement un changement ; le serveur relit ensuite les abonnements du client chez Stripe. Un événement répété, en retard ou dans le désordre donne donc le même résultat. En cas d'échec, rien n'est gardé et Stripe le renvoie.
- **Durée de l'offre** : fin de la période payée, plus 2 jours pour laisser passer le renouvellement ; 14 jours après un paiement refusé ; fin immédiate après un remboursement complet de la période en cours (l'abonnement est aussi résilié). Un remboursement partiel ne change rien.
- **Suppression du compte** : la demande arrête le renouvellement ; l'effacement, 30 jours plus tard, résilie d'abord l'abonnement et attend la nuit suivante si Stripe ne répond pas.
- **Chaque nuit à 3 h** : le job `ReconcileSubscriptions` compare les comptes clients à Stripe, pour rattraper les événements perdus, et oublie les identifiants d'événements de plus de 90 jours.
- **Base** : migration `1799000200000_create_billing_tables.ts`, tables `billing_customers` (compte ↔ client Stripe) et `billing_events` (identifiants des événements traités).
- **Configuration** : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY`, toutes ou aucune (sinon le serveur refuse de démarrer). Réglages côté Stripe : `server/app/billing/README.md`.
- **SPEC §9** : Stripe est retenu, Paddle n'est plus mentionné.
- **Pas encore fait** : essai sur un vrai compte Stripe, et passage de `users.unlimited_access_tokens` à faux par défaut le jour de l'ouverture.
