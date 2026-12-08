# 2026-12-08 — Phase 2 : données locales

Tout fonctionne sans serveur : l'interface lit et écrit uniquement dans IndexedDB (Dexie). Aucune route serveur ajoutée.

## Base locale (`web/src/db/`)

- Une base Dexie par compte, nommée `<slug de marque>-<id utilisateur>` (`helpers/local_database.ts`).
- Tables : `notebooks`, `notes`, `tags`, `note_tags`, `templates` (vide jusqu'aux modèles), `outbox`, `sync_state`, `conflicts` (ces deux dernières serviront en phase 4).
- `runWrite()` : chaque écriture est une lecture-modification-écriture dans **une seule transaction**, qui ajoute aussi la mutation correspondante dans l'`outbox` (`op` `upsert` ou `delete`, `base_revision` = dernière révision serveur connue). Les modifications rapides successives ne s'écrasent donc plus entre elles, y compris entre onglets.
- Identifiants UUID v7 générés côté client ; suppressions logiques (`deleted_at`), jamais physiques.

## Magasins Pinia

- `library` : reflet en direct (liveQuery) des tables du compte connecté.
- `notebooks`, `notes`, `tags` : actions métier (création, renommage, déplacement, corbeille, restauration, suppression définitive, duplication, tags insensibles à la casse avec couleur pastel).
- `navigation` : vue courante, note ouverte, sélection, tri, espace de travail et carnets dépliés (ces trois derniers mémorisés dans `localStorage`).
- `layout` : largeur et repli des colonnes, mémorisés.
- `auth` : le profil est mis en cache pour ouvrir l'application hors ligne ; un 401 le vide.

## Interface

- Trois colonnes redimensionnables (souris et flèches du clavier) et repliables.
- Barre latérale : toutes les notes, arbre des carnets imbriqués (icône Lucide, tuile pastel, compteur, menu d'actions, glisser-déposer pour réordonner ou imbriquer, dépôt de notes pour les déplacer), statuts, tags (renommer, supprimer), corbeille, bandeau d'espace de travail.
- Un carnet replié liste aussi les notes de ses sous-carnets ; carnet par défaut créé au premier lancement et non supprimable.
- Liste : extrait, date, statut, tags, chemin du carnet cliquable quand la liste mélange plusieurs carnets, notes épinglées en tête, tri par modification, création ou titre, sélection multiple avec actions en lot (déplacer, statut, tag, corbeille, restaurer, supprimer définitivement).
- Note ouverte : titre, carnet, statut, tags avec suggestions, épingler, dupliquer (Ctrl/Cmd+D), corbeille ; contenu en zone de texte Markdown provisoire (CodeMirror en phase 3), enregistré à chaque pause de frappe.
- Déconnexion : fenêtre proposant de garder ou d'effacer les données de l'appareil.
- Nouveaux composants de base, présents dans `/design-system` : `BaseIconButton`, `BaseDialog`, `ConfirmDialog`, `BaseSelect`, `BaseCheckbox`, `BaseMenu`, `PastelTile`.
- Libellés en français et en anglais (`locales/{fr,en}/notes.json`).

## Corrections après relecture

- « Vider la corbeille » ne supprime que les notes visibles (celles de l'espace de travail actif) ; la suppression définitive ignore toute note qui n'est plus dans la corbeille (restaurée dans un autre onglet, par exemple). Le compteur de la corbeille suit l'espace de travail.
- La corbeille d'un espace de travail montre aussi les notes des sous-carnets supprimés (`library.notebookRows` garde les carnets supprimés).
- Une note créée ou restaurée dans un espace de travail reste dedans (helper `note_placement.ts`).
- Le déplacement d'un carnet par glisser-déposer revérifie l'absence de cycle dans la transaction.
- Le brouillon de la note ouverte est enregistré quand la page est masquée ou fermée, et avant la fermeture de la base (déconnexion) ; une valeur stockée plus ancienne ne l'écrase plus pendant un enregistrement.
- `library.start` / `stop` s'exécutent l'un après l'autre ; `stop` enregistre d'abord les modifications en attente.
- Déconnexion possible hors ligne : la session serveur est fermée au prochain démarrage (`auth.pendingLogout`), l'utilisateur reste déconnecté d'ici là.
- Préférences (tri, espace de travail, carnets dépliés) rangées par utilisateur ; la vue, la note ouverte et la sélection sont oubliées à la déconnexion.
- Le carnet et le statut d'une note dans la corbeille ne sont plus modifiables (`BaseSelect` accepte `disabled`).

## Tests

- Vitest : helpers purs (arbre de carnets, filtres, tri, tags, corbeille, glisser-déposer, préférences…), couche Dexie avec `fake-indexeddb`, magasins, composables, composants.
- Playwright (`e2e/notes.spec.ts`) : carnets imbriqués et tags, statuts, épinglage, tri et duplication, corbeille, actions en lot, espace de travail et glisser-déposer, fonctionnement sans serveur et déconnexion avec ou sans effacement ; chaque parcours vérifie la persistance après rechargement.
