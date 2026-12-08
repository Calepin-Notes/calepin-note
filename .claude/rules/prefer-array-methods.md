---
description: Méthodes de tableau plutôt que boucles qui remplissent un accumulateur
paths:
  - "server/**/*.ts"
  - "web/src/**/*.{ts,vue}"
  - "shared/src/**/*.ts"
---

# Méthodes de tableau plutôt que boucles

Pas de `for` / `for…of` / `for…in` / `forEach` qui remplit un tableau, une `Map` ou un compteur déclaré au-dessus quand une méthode exprime l'intention.

| Intention | À écrire |
| --- | --- |
| Transformer chaque élément | `map` |
| Garder une partie | `filter` |
| Trouver | `find` / `findLast` |
| Tester une condition | `some` / `every` / `includes` |
| Transformer et aplatir | `flatMap` |
| Agréger | `reduce` |
| Regrouper par clé | `Map.groupBy` / `Object.groupBy` (Node 24) |
| Construire une `Map` / un objet | `new Map(items.map(…))` / `Object.fromEntries(…)` / `new Set(…)` |

```ts
// ❌ variable mutée, filter relancé à chaque tour
const byNotebook = new Map<string, Note[]>()
for (const id of notebookIds) {
  byNotebook.set(id, notes.filter((note) => note.notebook_id === id))
}

// ✅ un regroupement, puis une transformation
const grouped = Map.groupBy(notes, (note) => note.notebook_id)
const byNotebook = new Map(notebookIds.map((id) => [id, grouped.get(id) ?? []]))
```

## Quand la boucle reste le bon choix

- `await` **l'un après l'autre** (ordre ou débit à respecter, ex. mutations de sync appliquées dans l'ordre) : `for…of` avec `await`. Des appels indépendants : `Promise.all(items.map(…))`.
- Itérateur asynchrone ou générateur (`for await`, flux).
- Sortie anticipée (`break`) sur un gros volume qu'aucun `find` / `some` / `every` n'exprime.
- Un `reduce` moins lisible que la boucle : préférer `Map.groupBy`, `Object.fromEntries` ou une fonction nommée, sinon garder la boucle.

Pas de `forEach` : c'est une boucle déguisée. Si une règle ESLint le corrige automatiquement en `for…of`, ne pas s'en contenter quand la boucle produit une valeur.
