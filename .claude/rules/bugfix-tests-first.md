---
description: Tout correctif de bug est accompagné d'un test de non-régression écrit avant (ou avec) le fix
---

# Bugfix : tests avant / avec le correctif

Lorsque tu corriges un bug, **systématiquement** :

1. **Écrire un ou plusieurs tests** qui reproduisent le bug (comportement ou donnée qui provoquait l'erreur) ou décrivent le comportement attendu une fois corrigé, avec le framework du paquet concerné : Japa (`server/`, `node ace test`), Vitest (`web/`, `shared/`), Playwright (`web/`, parcours UI).
2. **Valider le correctif** :
   - test écrit avant le fix : il échoue avant, passe après ;
   - test écrit après le fix : il passe et couvre précisément le cas qui posait problème.
3. **Objectif** : le bug est corrigé et ne réapparaîtra pas.

## Exemples

- **Crash sur donnée manquante** : monter le composant avec des props `undefined` / `[]` et vérifier qu'il ne lève pas.
- **Mauvaise valeur affichée** : entrée connue → texte ou rendu attendu.
- **Erreur backend** : test functional ou unitaire qui appelle la route / le service avec le cas problématique et vérifie la réponse ou l'absence d'exception.
- **Bug de synchronisation** : scénario reproduit dans les tests de sync (deux clients, poussée rejouée, coupure réseau…).

## Quand c'est difficile

Si écrire le test avant le fix est trop coûteux, l'écrire **juste après**, en décrivant clairement le cas. Ne jamais livrer un fix sans test de non-régression.
