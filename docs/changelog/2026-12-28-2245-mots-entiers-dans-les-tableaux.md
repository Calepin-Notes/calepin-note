# 2026-12-28 : les mots d'un tableau restent entiers (#343)

- Aperçu de l'app et page de partage (`/s/:slug`) : un tableau trop large ne coupe plus ses mots (« colu / mn »). Ses colonnes gardent la largeur de leur mot le plus long, et le tableau défile dans son cadre, y compris avec une longue adresse dans une cellule.
- Hors d'un tableau, une longue adresse est toujours coupée pour tenir dans la page.
- App : l'éditeur et l'aperçu gardent leur place quel que soit leur contenu (`min-w-0` dans `NoteBody.vue`). Sans cela, un tableau large élargissait tout l'aperçu, coupé au bord de l'écran, au lieu de défiler.
- Règle dans `web/src/styles/main.css` (`overflow-wrap: break-word` sur les tableaux de `.markdown-preview`), commune aux guides de l'aide et au mode présentation.
- Tests : `web/e2e/share.spec.ts` (390 px, app et page de partage), `web/e2e/editor.spec.ts` (côte à côte), mesure `cutWords` dans `web/e2e/text_lines.ts`.
