# 2026-12-29 : page d'une note partagée, blocs de code en mode sombre (#412)

La page publique `/s/:slug` suivait déjà le mode sombre du visiteur, mais ses blocs de code restaient clairs. Ils suivent maintenant le thème de la page, fond compris. Rien ne change en mode clair.

- `makeSharedBodyStatic()` (`web/src/helpers/preview_dom.ts`) ne force plus le thème clair sur les blocs. Passer du clair au sombre pendant la lecture ne recalcule rien.
- **Impression** : les blocs restent clairs sur papier, même chez un visiteur en sombre (classe `print-light`, règle générée par `web/build/brand_plugin.ts`).
- Les exports HTML ne changent pas : toujours clairs.
- Chaque couleur du code reste à 4,5:1 au moins sur le fond du bloc.
- Tests : `share.spec.ts` (clair, sombre, impression), `preview_dom.spec.ts`, `brand_plugin.spec.ts`. Brief de marque à jour ; la SPEC ne disait rien de la page partagée sur ce point.
