# 2026-12-29 15:30 : une infobulle de base pour les boutons à icône (#326)

Les boutons à icône ne disaient leur nom et leur raccourci que par l'attribut `title` : rien au focus clavier, un délai et un aspect décidés par le système, et un raccourci écrit en dur (« Ctrl/Cmd+E ») même quand l'utilisateur l'avait changé.

- **Infobulle dans les couleurs du thème** : elle apparaît au survol après 0,4 s, et tout de suite au focus clavier. Elle disparaît quand on quitte le bouton, qu'on l'utilise ou qu'on appuie sur Échap (qui garde ses autres effets). Une seule à l'écran, jamais au doigt, jamais au-dessus d'un menu ou d'un panneau ouvert par le même bouton.
- **Raccourci en vigueur** : l'en-tête de l'éditeur (note précédente et suivante, aperçu, côte à côte, plan, mode sans distraction, actions) et la barre de sélection (gras, italique, assistant) montrent les touches réelles de la plateforme, celles choisies dans les réglages comprises.
- **Lecteurs d'écran** : le raccourci quitte le nom des boutons (« Aperçu seul » au lieu de « Aperçu seul (Ctrl/Cmd+E) ») et passe dans `aria-keyshortcuts`. L'infobulle, qui répète la même chose, leur est cachée.
- L'attribut `title` disparaît de `BaseIconButton`, `BaseMenu`, `BasePopover` et du bouton flottant « Nouvelle note » du téléphone. Il reste où il complète un texte ou une prise, pas un bouton : date complète d'une note, détail de la synchronisation, prise des colonnes, pastille d'un carnet.

Fichiers créés : `web/src/components/base/BaseTooltip.vue`, `web/src/composables/useTooltip.ts` (quand la montrer), `web/src/composables/useBindingHint.ts` (touches d'une commande), leurs tests, `web/e2e/tooltip.spec.ts`. `ariaKeyShortcuts()` dans `web/src/helpers/key_display.ts`.
