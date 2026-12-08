---
description: Contrôleurs fins, logique et requêtes dans les services, erreurs de domaine dans app/exceptions, types partagés dans @calepin/shared
paths:
  - "server/app/controllers/**/*.ts"
  - "server/app/services/**/*.ts"
  - "server/app/exceptions/**/*.ts"
  - "shared/src/**/*.ts"
---

# Contrôleurs fins et erreurs de domaine

## Contrôleur

Dans l'ordre : utilisateur (`auth.getUserOrFail()`) → validation (`request.validateUsing`) → appel du service → réponse via transformer (`serialize(...)`) avec le bon statut.

- **Aucune requête Lucid dans un contrôleur** (`Model.query()`, `.related().query()`, `Model.find`) : tout passe par `server/app/services/`.
- **Aucune logique de formatage** dans le contrôleur : transformer.
- Action courte (~10 lignes ; au-delà, déplacer dans le service).
- Service injecté : `@inject()` sur le contrôleur + `constructor(private notesService: NotesService)`.
- Pas de `try/catch` pour traduire une erreur métier en réponse : `server/app/exceptions/handler.ts` s'en charge.

## Service (`server/app/services/<domaine>_service.ts`)

- Toute lecture et écriture d'une entité de l'utilisateur passe par la **portée propriétaire centralisée** (voir `owner-scope`). Entité d'un autre utilisateur → erreur **404** (`XNotFoundError`), jamais 403 : ne pas confirmer l'existence.
- Droits liés à l'offre (nombre de jetons MCP, quota de stockage, accès MCP) : toujours via `PlanService` (SPEC §9), jamais une condition locale.
- JSDoc sur les méthodes publiques.
- La règle métier pure vit dans un helper testé ; le service orchestre (requêtes, transactions, appels externes).
- Une violation d'index unique attendue (ex. nom de tag unique par utilisateur, e-mail déjà pris) se traduit en erreur de domaine, **jamais une 500**.
- Les écritures multiples se font dans une transaction ; les invariants concurrents (révision, `sync_seq`) se vérifient sous verrou de ligne dans la transaction qui écrit.

## Erreurs (`server/app/exceptions/<domaine>_errors.ts`)

- Une classe par cas, **jamais définie inline** dans un contrôleur ou un service.
- Elles étendent une classe commune `DomainException` (`status` + `code` `E_*`) ; `handler.ts` les rend en `{ message, code }` + statut. Ajouter le `code` à `ignoreCodes` du handler (erreur attendue, pas d'alerte).

```ts
export class NoteNotFoundError extends DomainException {
  constructor(message: string = 'Note not found') {
    super(message, { status: 404, code: 'E_NOTE_NOT_FOUND' })
  }
}
```

## Types

Les types d'entrée/sortie des services et contrôleurs ne sont jamais définis inline dans `server/app/` : ils vivent dans `@calepin/shared` (`shared/src/`, un fichier par domaine) quand le client les utilise, sinon dans un fichier de types du domaine côté serveur.

## Validators

`server/app/validators/` ; un validator par action (`createNoteValidator`, `updateNoteValidator`) ; `vine.create(...)` (jamais `vine.compile`, déprécié) ; valeurs d'enum depuis les constantes partagées.
