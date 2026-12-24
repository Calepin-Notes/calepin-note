# 2026-12-24

## L'assistant de premier lancement utilise la galerie de modèles (#239)

- Les structures de départ ne portent plus le texte de leurs modèles : `web/src/onboarding/starter_*.ts` cite une entrée de la galerie (`key`) et le carnet de la structure où vont ses notes (`notebook`, chemin de clés comme `product/bugs`). `fillStarterPack()` prend le texte dans la galerie et ajoute la ligne `notebook` à l'en-tête.
- Nouveau choix à l'étape des structures, « D'autres modèles, par thème » (`TemplateThemes.vue`) : chaque thème coché ajoute ses modèles, sans carnet imposé. Un modèle déjà apporté par une structure, ou déjà copié depuis la galerie, même renommé, n'est pas ajouté une seconde fois.
- Une structure choisie après un thème range dans ses carnets les modèles déjà ajoutés, sans en créer un second, s'ils sont restés identiques à ceux de la galerie. Un modèle modifié par l'utilisateur n'est pas touché.
- Les modèles créés par l'assistant portent leur `catalog_key` : la galerie les marque « Ajouté ». Ceux créés avant cette version gardent un `catalog_key` vide et ne sont pas marqués.
- Les identifiants des modèles des structures ne changent pas ; ceux des thèmes dérivent de la clé de la galerie. Deux appareils qui terminent l'assistant avec les mêmes choix ne créent pas de doublon.
- Le modèle « Tâche pour un agent » créé par l'assistant ne porte plus que le tag `agent` (avant : `agent` et `brief`), comme dans la galerie.
- Tests : `starter_content.spec.ts`, `starter_plan.spec.ts`, `onboarding.spec.ts`, `TemplateThemes.spec.ts`, parcours Playwright dans `web/e2e/onboarding.spec.ts`.
