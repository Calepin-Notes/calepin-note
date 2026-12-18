# 2026-12-18

## Galerie de modèles par thème : catalogue, `catalog_key` et galerie dans les réglages (#237)

Première tranche de la galerie de modèles (SPEC §8.6, parapluie #236).

- **Catalogue** livré avec l'application, en lecture seule : `web/src/templates_catalog/` (`catalog.ts` pour les types et les thèmes, `catalog_fr.ts` et `catalog_en.ts` pour le contenu, mêmes clés dans les deux langues).
  - Sept thèmes : `work`, `dev`, `personal`, `learning`, `writing`, `life`, `business` ; leurs noms sont traduits (`templates.gallery.themes.*`).
  - Chaque entrée a une clé stable, un thème, un titre, une description d'une phrase et un corps dans la syntaxe de la phase 6 (front matter, variables, bloc `<!-- agent: … -->`). Une entrée peut fixer des tags et un statut, jamais un carnet.
  - Contenu de départ : les 9 modèles de l'assistant de premier lancement, sans leur ligne `notebook`. L'assistant garde encore sa propre copie jusqu'à #239 ; le reste du contenu arrive avec #240.
- **Champ `catalog_key`** sur `templates` : chaîne de 100 caractères au plus, nulle pour les modèles de l'utilisateur.
  - Il vaut la clé de l'entrée quand le modèle est une copie de la galerie. Il est conservé quand la copie est modifiée.
  - Synchronisé : validateur de `data`, registre `sync_entities`, transformer. Il figure aussi dans l'export du compte.
  - Migration `add_catalog_key_to_templates_table`.
  - Côté client, version 10 de la base Dexie : les modèles déjà enregistrés reçoivent `catalog_key: null`, sans rien ajouter à la file d'envoi.
- **Galerie dans Réglages › Modèles** (`components/templates/TemplateGallery.vue`, ancre `#template-gallery`) :
  - modèles regroupés par thème, avec un filtre par thème (boutons à `aria-pressed`) ;
  - recherche dans le titre, la description et le nom du thème, sans tenir compte des accents ni de la casse (`helpers/template_gallery.ts`) ;
  - aperçu de la note que le modèle créerait (`TemplateGalleryPreview.vue`) ;
  - « Ajouter à mes modèles » (`templates.addFromCatalog`) crée une copie qui garde la clé, et une annonce pour les lecteurs d'écran confirme l'ajout ;
  - repère « Ajouté » quand une copie non supprimée existe (`templates.catalogKeys`). Ajouter de nouveau reste possible.
- Suites de la relecture :
  - `catalog_key` n'est envoyé que dans la mutation de création, et seulement s'il n'est pas nul (`setOnCreation` dans `helpers/outbox.ts`, règle ajoutée à `docs/sync-protocol.md`) : un serveur plus ancien que le client refuse les clés qu'il ne connaît pas, et un champ absent garde sa valeur. Une modification d'une copie de la galerie passe donc aussi sur un tel serveur ; seule la création y reste marquée non synchronisée.
  - le serveur vérifie le format de la clé (`catalogKeyPattern`, mots en minuscules séparés par des tirets) ;
  - la galerie tire ses identifiants de `useId` et dit quand une copie a échoué.
- SPEC §5 (champ `catalog_key`) et §8.6 (galerie) complétés.

Vérifications :
- Japa : push et pull de `catalog_key`, clé conservée par une modification qui ne la renvoie pas, clé trop longue refusée, modèle d'un autre utilisateur traité comme inexistant, transformer.
- Vitest : catalogue (clés uniques, mêmes clés et thèmes dans les deux langues, aucun carnet, statuts connus, rendu sans bloc agent), filtre de la galerie, store (copie avec sa clé, clé conservée à la modification, repère retiré à la suppression), composant galerie, mise à niveau Dexie v10.
- Playwright `e2e/template_gallery.spec.ts` : filtre, recherche, aperçu, ajout, repère « Ajouté » ; après un rechargement complet, la copie et sa clé viennent de Dexie.
