# 2026-12-15 — Un seul carnet par défaut quand le navigateur se croit hors ligne

Correctif, issue #185 : les tests de bout en bout échouaient au hasard parce que des comptes finissaient avec deux carnets « Inbox ».

## Cause

- Un nouvel appareil ne crée le carnet par défaut qu'après son premier tirage, pour reprendre celui du compte. Mais l'attente s'arrêtait aussi tout de suite quand `navigator.onLine` valait `false` ou à l'événement `offline`.
- Ces indicateurs peuvent annoncer « hors ligne » alors que le serveur répond (changement de réseau sur la machine, par exemple) : l'appareil créait alors son propre « Inbox » avant de tirer celui du compte. Les deux restaient ; seul le marquage « par défaut » était réconcilié.

## Comportement

- L'appareil attend désormais son premier tirage complet, ou qu'un cycle de synchronisation échoue vraiment faute de réseau. Hors ligne pour de bon, la requête échoue aussitôt : le carnet par défaut est créé comme avant.
- `navigator.onLine` et l'événement `offline` ne décident plus de la création ; ils servent toujours à l'indicateur de synchronisation.

## Fichiers

- `web/src/sync/engine.ts` : nouvelle option `onUnreachable`, appelée quand un cycle échoue sur une erreur réseau.
- `web/src/stores/sync.ts` : `waitForFirstPull` n'écoute plus `navigator.onLine` ni l'événement `offline` ; l'attente est levée par `onUnreachable`.
- `docs/sync-protocol.md` (« Carnet par défaut ») mis à jour.
- Tests : `web/src/stores/sync.spec.ts`, `web/src/sync/engine.spec.ts`, et un parcours Playwright dans `web/e2e/sync.spec.ts` (appareil qui se croit hors ligne alors que le serveur répond).
