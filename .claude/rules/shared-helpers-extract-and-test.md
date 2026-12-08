---
description: Toute fonction utilitaire vit dans un fichier de helpers et est testée unitairement
paths:
  - "server/**/*.ts"
  - "web/src/**/*.{ts,vue}"
  - "shared/src/**/*.ts"
---

# Helpers extraits et testés

- Toute fonction utilitaire (calcul pur, formatage, parsing, normalisation, conversion, règle métier sans effet), **où qu'elle soit nécessaire** (contrôleur, service, job, validator, transformer, middleware, composant, composable, store, moteur de sync), vit dans un fichier de helpers, exportée et **testée dans la même modification**.
- Emplacement : `shared/src/helpers/<domaine>.ts` si elle sert au serveur et au client ou relève du protocole (fusion à trois voies, règles de conflit, dates…) ; sinon `server/app/helpers/` ou `web/src/helpers/`. Nom de fichier orienté domaine (`date_format.ts`, `merge.ts`).
- **Un fichier de helpers = un fichier de test miroir** (`<nom>.spec.ts`), avec `test()`.
- Jamais de fonction utilitaire définie au niveau module ou en méthode `private` d'un autre fichier, ni dans le `<script setup>` d'un composant, sauf **très bonne raison** (dépend d'un état injecté, ou simple étape d'orchestration à effets), justifiée par un commentaire.
- Avant d'en créer une, chercher si un helper existant la couvre déjà. Les pages et composants **importent** les helpers, ne les dupliquent pas.
