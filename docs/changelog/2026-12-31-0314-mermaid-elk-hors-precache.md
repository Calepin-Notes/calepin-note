# 2026-12-31 : la mise en page ELK de Mermaid n'est chargée que sur demande (#50)

**Problème** : ELK, la mise en page par défaut de Mermaid 12, est le plus gros fichier du build (1 502 554 octets, 461 ko en gzip). Tous les diagrammes de flux, de classes, d'états, d'entités-relations et d'exigences le chargeaient, et le service worker le téléchargeait à l'installation sur chaque appareil, même sans aucun diagramme.

## Comportement

- **Les diagrammes ordinaires sont dessinés avec dagre**, une mise en page bien plus légère, en ligne comme hors ligne. Leur aspect change un peu : flèches courbes au lieu de flèches à angles droits, espacements légèrement différents. Les cartes mentales et les couloirs (`swimlane`) gardent leur propre mise en page ; les autres types ne changent pas.
- **ELK reste disponible** pour un diagramme qui le demande dans son en-tête (`config:` puis `layout: elk`). Le mot-clé `flowchart-elk` est désormais dessiné avec dagre.
- **Hors ligne**, un diagramme ELK s'affiche si ELK a déjà servi en ligne sur l'appareil. Sinon, sa source reste affichée avec un message qui invite à se connecter. Une nouvelle version de l'application peut demander de le recharger une fois en ligne. L'export HTML garde alors la source du diagramme, comme pour tout diagramme qui ne peut pas être dessiné.
- Un diagramme en erreur ne laisse plus le dessin « Syntax error in text » de Mermaid dans la page.

## Mesures

| | Avant | Après |
| - | - | - |
| Précache | 655 fichiers, 18 165 Kio | 654 fichiers, 16 699 Kio |

## Technique

- `web/src/markdown/diagrams.ts` : `layout: 'dagre'` et ses deux exceptions, `suppressErrorRendering`, `DiagramPartMissingError` (reconnue par l'événement `vite:preloadError` de Vite, les navigateurs formulant chacun l'erreur à leur façon).
- `web/build/pwa_config.ts` : `PRECACHE_GLOB_IGNORES` et `ELK_LAYOUT_CACHING` (cache `elk-layout`, un seul fichier, uniquement une réponse JavaScript : le serveur répond à un fichier inconnu par la page de l'application).
- Texte `editor.preview.diagramPartMissing` (en, fr).
- Tests : specs Vitest de ces fichiers et de `usePreviewDiagrams`, deux parcours hors ligne dans `web/e2e/offline.spec.ts`.
