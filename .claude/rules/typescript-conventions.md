---
description: TypeScript strict et fonctions courtes, simples, testables
paths:
  - "server/**/*.ts"
  - "web/src/**/*.{ts,vue}"
  - "shared/src/**/*.ts"
---

# TypeScript et lisibilité

## TypeScript

- Mode strict partout. Aucun `any` non justifié : `unknown` + rétrécissement si nécessaire.
- Interfaces préférées aux alias de type pour les objets.
- `camelCase` pour variables et fonctions, `PascalCase` pour classes, interfaces et composants ; fichiers serveur en `snake_case`.
- Code, identifiants, commentaires et noms de tests en anglais.

## Fonctions simples et courtes

Une fonction fait **une seule chose** et porte le nom de ce qu'elle fait. Dès qu'elle devient complexe, la découper en fonctions (ou méthodes `private`) nommées et testables :

- **~30 lignes** au plus ;
- **2 niveaux d'imbrication** au plus : retours anticipés (guard clauses) plutôt que `if` imbriqués ou `else` après un `return` ;
- **3 paramètres** au plus ; au-delà, un objet typé ;
- pas de ternaires imbriqués ni de longues chaînes `if / else if` : table de correspondance (`Record<Clé, Valeur>`) ou fonctions dédiées ;
- condition longue extraite dans une variable ou fonction au nom explicite (`const isStale = …`) ;
- **calcul pur séparé des effets** : la règle vit dans une fonction pure testable sans base ni HTTP ni IndexedDB ; le service, le store ou le moteur de sync orchestre.

Si ESLint vérifie ces seuils (`complexity`, `max-depth`, `max-lines-per-function`, `no-nested-ternary`, `no-else-return`), tout fichier créé ou modifié n'ajoute aucun avertissement.
