# 2026-12-16

## App de bureau : signaux temps réel par le transport (issue #112)

- L'app de bureau reçoit maintenant les signaux temps réel (canal Transmit `users/<id>`) : une modification faite sur le web ou sur un autre appareil déclenche une synchronisation dans la seconde, sans attendre le tirage périodique de 30 s (qui reste en place).
- Un `EventSource` du navigateur ne peut pas passer par le plugin HTTP de Tauri : `web/src/api/realtime.ts` fournit à `@adonisjs/transmit-client` un `eventSourceFactory` et un `httpClientFactory` qui passent par le transport (`httpFetch`). Les POST `/__transmit/subscribe` et `/__transmit/unsubscribe` portent l'en-tête CSRF comme toute autre requête.
- Nouveau fichier `web/src/api/transport_event_source.ts` : `ServerSentEventParser` (découpage incrémental d'un flux `text/event-stream`, commentaires ignorés, `retry:` pris en compte) et `TransportEventSource`, imitation d'`EventSource` qui lit le corps de la réponse par morceaux : `open`, `message`, puis `error` et nouvelle tentative après 3 s si le flux tombe ; `error` sans nouvelle tentative si le serveur refuse le flux (statut autre que 200 ou type autre que `text/event-stream`).
- Aucun changement côté serveur ni côté Rust : la permission `http:default` autorise déjà la lecture du corps par morceaux.
- Le web garde l'`EventSource` du navigateur, sans changement.
- Tests : `web/src/api/transport_event_source.spec.ts`, `web/src/api/realtime.spec.ts`.
