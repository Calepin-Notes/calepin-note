# 2026-12-18

## Déploiement : Caddy, en-têtes de sécurité et Content-Security-Policy (#218, phase 16)

Deuxième tranche de la phase 16 (SPEC §11.16, parapluie #222). Elle reprend #120, #133 et la partie proxy de #45.

- **Content-Security-Policy activée** (Shield), définie une seule fois dans `@calepin/shared` (`content_security_policy.ts`) :
  - `default-src 'self'` ;
  - `script-src 'self' 'wasm-unsafe-eval'` (Shiki) ;
  - `style-src 'self' 'unsafe-inline'` (CodeMirror, Mermaid, KaTeX) ;
  - images de notes de toute origine, comme sur le bureau ;
  - `worker-src 'self' blob:`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`.
  - **`connect-src` est une liste fermée** :
    - l'app elle-même ;
    - `raw.githubusercontent.com` pour les extraits GitHub (#120) ;
    - les fournisseurs d'IA proposés par nom (#133) ;
    - `localhost` et `127.0.0.1`, pour les modèles locaux comme Ollama ou LM Studio ;
    - `CSP_CONNECT_EXTRA`, une nouvelle variable : origines séparées par des virgules, validées au démarrage, pour un service compatible OpenAI à une adresse personnelle.
  - La vraie barrière contre un script injecté est `script-src 'self'` : aucun script en ligne ni tiers ne s'exécute. Fermer `connect-src` réduit seulement les adresses joignables par `fetch`. Les images pouvant venir de partout, ce n'est pas une protection complète contre les fuites. Le prix à payer : l'administrateur doit ajouter lui-même le fournisseur « personnalisé ».
  - Un changement de `CSP_CONNECT_EXTRA` sans nouvelle version de l'app n'atteint pas tout de suite les PWA installées. Le service worker sert `index.html` depuis son cache, avec la politique en vigueur à l'installation. La nouvelle politique arrive avec la version suivante de l'app.
  - Les adresses des fournisseurs passent dans `shared/src/assistant_providers.ts`. Les réglages de l'assistant et la CSP lisent la même liste, donc un fournisseur ajouté est autorisé automatiquement.
- **`GET /` reçoit enfin les en-têtes de sécurité.** Le middleware des fichiers statiques sert `index.html` avant le routeur, donc avant Shield : la page d'accueil n'avait ni X-Frame-Options, ni nosniff, ni CSP. `config/static.ts` les pose maintenant sur les fichiers `.html` (`app/helpers/static_headers.ts`), avec `Cache-Control: no-cache`.
  - Fichiers hachés de `assets/` : `public, max-age=31536000, immutable`.
  - `sw.js` et `manifest.webmanifest` : `no-cache`.
- **Tests e2e sous la CSP** : `vite preview`, qui sert le SPA aux tests Playwright, pose la même politique. Toute la suite e2e tourne donc sous la CSP de production, avec `CSP_CONNECT_EXTRA=https://llm.example.test` pour le fournisseur personnalisé.
- **`docker/Caddyfile`** :
  - site `APP_DOMAIN` sans valeur par défaut en dur, HTTPS automatique ;
  - `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (caméra, micro, géolocalisation, paiement, USB coupés), en-tête `Server` retiré ;
  - HSTS et nosniff ajoutés seulement s'ils manquent, pour que les valeurs de l'app restent prioritaires ;
  - compression zstd et gzip.
  - Flux temps réel (Transmit, #45) : Caddy transmet les `text/event-stream` sans tampon et ne les compresse pas, car Transmit envoie `Cache-Control: no-transform`. Il n'a pas de délai de lecture par défaut, et le ping de 30 s suffit. Aucune règle particulière n'est donc nécessaire, et le test de fumée le vérifie.
- **Lecture des titres de pages (#120)** : `isPublicAddress` refusait déjà les plages privées et ULA. Des tests couvrent désormais les plages du réseau Docker de production (`172.30.0.0/24`, `fd5c:a1e9:0:1::/64`). Pas de proxy sortant sur un VPS : `PageFetcher` reste en connexion directe.
- **Bureau (#133)** : rien à changer. Les appels aux fournisseurs passent par le client natif depuis #136, et la CSP Tauri reste distincte.

Vérifications :
- Vitest (`shared`) : directives, origines des fournisseurs (chaque adresse préréglée est couverte), `CSP_CONNECT_EXTRA` (origines invalides refusées), format de l'en-tête identique à celui de Shield. Vitest (`web`) : en-tête de `vite preview`.
- Japa : `static_headers`, CSP sur une page servie par le routeur et sur un document statique (avec X-Frame-Options, nosniff, no-cache), plages Docker refusées par le garde SSRF.
- Playwright (`e2e/content_security_policy.spec.ts`) :
  - le document `/` porte la politique ;
  - code, maths, diagramme et extrait GitHub s'affichent sans violation ;
  - un fournisseur préréglé et celui de `CSP_CONNECT_EXTRA` sont joignables ;
  - un appel vers une autre origine est bloqué et signalé.
  - Les 208 tests e2e passent sous la CSP.
- `pnpm test:docker` : en-têtes à travers Caddy (CSP, Referrer-Policy, Permissions-Policy, HSTS, nosniff, pas de `Server`), cache `immutable` et compression gzip des assets. Une inscription à travers Caddy (CSRF, cookie de session) envoie son e-mail de vérification en SMTP, capté par Mailpit (`docker/docker-compose.smoke.yml`, test uniquement). Le flux temps réel s'ouvre en `text/event-stream`, non compressé, et son premier événement arrive tout de suite.
