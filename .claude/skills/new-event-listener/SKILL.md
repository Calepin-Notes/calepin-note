---
name: new-event-listener
description: Crée une paire Event + Listener AdonisJS dans server/ et la câble — event typé, listener injecté, dispatch depuis un service, enregistrement, tests. Ex. /new-event-listener note_written_by_agent
---

# Nouvel event + listener : $ARGUMENTS

Lis `server/start/events.ts` (s'il existe), `server/app/events/` et `server/app/listeners/` avant d'écrire. Vérifie la forme actuelle dans la doc AdonisJS 7.

## Fichiers

**1. `server/app/events/<event_name>.ts`**

```ts
import type <Model> from '#models/<model>'
import { BaseEvent } from '@adonisjs/core/events'

export default class <EventName> extends BaseEvent {
  constructor(public readonly <entity>: <Model>) {
    super()
  }
}
```

Le dispatch est hérité de `BaseEvent`.

**2. `server/app/listeners/<listener_name>.ts`** — `on_<event_name>.ts` pour une réaction directe, `send_<action>_notification.ts` pour une notification.

```ts
import type <EventName> from '#events/<event_name>'
import <Service> from '#services/<service>'
import { inject } from '@adonisjs/core'

@inject()
export default class <ListenerName> {
  constructor(private service: <Service>) {}

  async handle(event: <EventName>) {
    // reaction to the event
  }
}
```

**3. Dispatch depuis le service appelant**, après l'action principale : `await <EventName>.dispatch(<entity>)`.

**4. Câblage** — `server/start/events.ts` :

```ts
emitter.listen(<EventName>, [() => import('#listeners/<listener_name>')])
```

Plusieurs listeners possibles pour un même event. Régénérer les fichiers d'index d'AdonisJS si la doc le demande (`server/.adonisjs/server/`).

## Règles

- Event : `extends BaseEvent`, payload en propriétés `readonly` du constructeur ; pas de contenu de note inutile dans le payload.
- Listener : `@inject()` si des services sont nécessaires, méthode `handle(event)`, **une seule responsabilité**.
- Dispatch toujours depuis un **service**, jamais depuis un contrôleur.

## Checklist

- [ ] `pnpm typecheck` OK
- [ ] Event câblé
- [ ] Dispatch dans le service
- [ ] Tests : le listener (unitaire) et l'effet observable du dispatch
- [ ] Changelog : `docs/changelog/YYYY-MM-DD-HHMM-<slug>.md`
