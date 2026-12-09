# 2026-12-08

## Phase 6 : palette de commandes, raccourcis personnalisables, plan de la note (SPEC §8.1, §8.5, §8.9)

### Registre central des commandes

- Une seule liste typée de commandes : `web/src/commands/app_commands.ts` (contextes `app` et `list`, exécutées hors de l'éditeur) et `web/src/editor/editor_commands.ts` (contexte `editor`, exécutées par CodeMirror). Chaque commande a un identifiant stable, une clé de libellé (`locales/{fr,en}/commands.json`), un contexte, ses raccourcis par défaut, son action et, si besoin, une garde `enabled()` (note ouverte, historique disponible…).
- Contextes :
  - `app` (« Partout ») : sur tout l'écran des notes, éditeur compris ; un raccourci sans Ctrl/Cmd (séquence `g a`) est ignoré pendant la saisie dans un champ ;
  - `list` (« Liste de notes ») : hors des champs de saisie (Ctrl/Cmd+D duplique la note ouverte) ;
  - `editor` (« Éditeur ») : dans l'éditeur Markdown (gras, italique, joindre, trier, changer la casse).
- Un seul écouteur clavier (`useKeyboardShortcuts`, monté avec l'écran des notes) remplace `useEditorShortcuts` et `useNoteShortcuts` ; gardes conservées : rien derrière une boîte de dialogue modale, une commande indisponible laisse ses touches au navigateur (Ctrl/Cmd+P imprime sans note ouverte).
- Dans l'éditeur, les raccourcis `app` avec Ctrl/Cmd passent avant les touches propres de CodeMirror (par exemple Ctrl/Cmd+[ et ] servent à l'historique de navigation, plus à l'indentation) ; les commandes de l'éditeur sont fournies à CodeMirror par un compartiment reconfiguré à chaque changement.
- Raccourcis par défaut : palette Ctrl/Cmd+K, nouvelle note Ctrl/Cmd+Alt+N, dupliquer Ctrl/Cmd+D, note précédente / suivante Ctrl/Cmd+[ / ], aperçu Ctrl/Cmd+E, côte à côte Ctrl/Cmd+P, sans distraction Ctrl/Cmd+Maj+D, actions de la note Ctrl/Cmd+J, barre latérale Ctrl/Cmd+\, toutes les notes `g a`, corbeille `g t`, réglages Ctrl/Cmd+virgule, liste des raccourcis `?`, gras Ctrl/Cmd+B, italique Ctrl/Cmd+I, joindre / trier / casse Ctrl/Cmd+Alt+J / S / U. Sans raccourci par défaut : plan de la note, liste de notes, synchroniser maintenant.

### Format des raccourcis et séquences

- Format texte : touches d'un accord jointes par `+` (`mod+shift+d`, `mod` = Ctrl ou Cmd), accords d'une séquence séparés par une espace (`g a`, `mod+k mod+s`), trois accords au plus (`helpers/key_bindings.ts`). Maj n'est notée qu'avec les lettres et les touches nommées : `?` fonctionne quelle que soit la disposition du clavier. AltGr (caractère tapé) n'est jamais pris pour un raccourci ; avec Alt sur macOS, la lettre physique est lue.
- Affichage selon la plateforme : ⌘⇧D sur macOS, Ctrl+Shift+D ailleurs, touches nommées en symboles (`helpers/key_display.ts`, composant `BaseKbd`).
- Séquences : délai d'une seconde entre deux touches (`helpers/key_sequences.ts`) ; une touche qui ne prolonge pas la séquence est réessayée seule.

### Raccourcis personnalisés

- Gardés **sur l'appareil**, par utilisateur, comme les autres préférences d'affichage (`localStorage`, clé `shortcuts.overrides.<id utilisateur>`, store `stores/shortcuts.ts`) : changer, désactiver, rétablir une commande, tout rétablir.
- Conflits détectés avant l'enregistrement : même raccourci, ou l'un commence l'autre (`g` et `g n`), dans le même contexte ou avec un raccourci `app` ; message nommant la commande et son contexte, enregistrement refusé.
- **Réglages > Raccourcis clavier** (`components/settings/ShortcutsSection.vue`, ancre `#shortcuts`) : commandes regroupées par contexte, recherche floue, bouton « Changer » ouvrant un champ d'enregistrement (une combinaison ou deux à la suite ; Échap annule, Tab sort du champ), « Désactiver », « Rétablir », « Tout rétablir ».

### Palette de commandes (Ctrl/Cmd+K)

- Boîte de dialogue modale (`components/app/CommandPalette.vue`, motif combobox + listbox, flèches, Entrée, Échap) : recherche floue (`helpers/fuzzy.ts`) parmi les commandes disponibles (avec leur raccourci), les carnets (chemin complet), les tags, les titres et les tâches de la note ouverte ; caractères trouvés surlignés.
- Préfixes facultatifs : `>` commandes, `/` carnets, `#` tags, `@` titres et tâches.
- Choisir : exécute la commande, affiche le carnet (en quittant l'espace de travail s'il n'en fait pas partie) ou le tag, ou fait défiler l'éditeur et l'aperçu jusqu'au titre ou à la tâche.
- Commande « Raccourcis clavier » : ouvre Réglages > Raccourcis clavier.

### Plan de la note

- Bouton « Plan de la note » dans l'en-tête de l'éditeur (`components/editor/NoteOutline.vue`) : titres indentés selon leur niveau ; un clic amène le titre dans l'éditeur et l'aperçu ; la section où se trouve le curseur (ou le haut de l'aperçu affiché seul) est marquée (`aria-current`, fond et graisse). Aussi ouvert par la commande « Afficher le plan de la note ».

### Recherche floue dans les menus de carnets et de tags

- Nouveau composant `BaseSearchSelect` (bouton + champ de filtre + liste) pour le carnet de la note et « Déplacer vers » des actions en lot.
- Suggestions de tags par recherche floue (les noms qui commencent par la saisie d'abord), caractères trouvés surlignés (`BaseFuzzyText`).

### Fichiers créés

- `web/src/commands/{types,app_commands}.ts`, `web/src/editor/editor_commands.ts`
- `web/src/helpers/{key_bindings,key_display,key_sequences,shortcuts,palette,outline,fuzzy_highlight}.ts` (+ tests)
- `web/src/stores/{shortcuts,palette}.ts`
- `web/src/composables/{useCommands,useKeyboardShortcuts,useEditorKeymap,useCommandPalette,useShortcutSettings,useActiveOption}.ts`
- `web/src/components/base/{BaseKbd,BaseFuzzyText,BaseSearchSelect}.vue` (ajoutés au catalogue `/design-system`)
- `web/src/components/app/CommandPalette.vue`, `web/src/components/editor/NoteOutline.vue`, `web/src/components/settings/{ShortcutsSection,ShortcutRow,ShortcutRecorder}.vue`
- `web/src/locales/{fr,en}/{commands,shortcuts}.json`
- Tests de bout en bout : `web/e2e/{palette,shortcuts,outline}.spec.ts`

## Correctifs de revue

- **Ctrl sur Mac** : sur les plateformes Apple, `mod` correspond uniquement à Cmd (comme le `Mod-` de CodeMirror). Ctrl y devient un modificateur distinct `ctrl` (affiché ⌃, `Ctrl-` pour CodeMirror), que l'on peut enregistrer : Ctrl+E, Ctrl+P ou Ctrl+K restent les touches d'édition de ligne des champs de texte. Sous Windows et Linux, Ctrl reste `mod` et les combinaisons avec la touche Windows/Super sont laissées au système.
- **AltGr / Ctrl+Alt** (dispositions européennes sous Windows) : la frappe n'est considérée comme la saisie d'un caractère que si AltGr produit un caractère propre (`ś` en polonais, `€` en AZERTY) ; Ctrl+Alt+N ou Ctrl+Alt+T déclenchent de nouveau `mod+alt+n` / `mod+alt+t` (helper `typesCharacter`).
- **Palette de commandes** : fermée quand le shell est démonté et quand le compte change (sinon Ctrl/Cmd+K ne l'affichait plus) ; affichée au montage si elle a été demandée avant.
- **Raccourcis personnalisés vérifiés** : dans l'éditeur, Ctrl/Cmd ou Alt est obligatoire ; ailleurs, une séquence ne peut pas commencer par une touche de navigation ou d'activation seule (Entrée, Espace, Tab, Échap, flèches, Retour arrière…). Message dédié dans l'enregistreur (`shortcuts.problems.*`, fr et en ; helper `bindingProblem`).
- **Saisie IME et répétition** : les frappes d'une composition IME (`isComposing`, code 229) sont ignorées par la palette, `BaseSearchSelect` et les raccourcis globaux (helper `isComposingKey`) ; une touche maintenue n'exécute pas de nouveau sa commande (la répétition est absorbée).
- **Éditeur** : un raccourci de l'application n'est réservé dans CodeMirror que si sa commande peut s'exécuter ; sinon CodeMirror garde sa touche (Ctrl/Cmd+[ et ] indentent quand l'historique est vide).
- **Séquences limitées à deux touches** partout (`maxChords`, enregistreur et lecture des raccourcis enregistrés).
- **Popovers** : une fenêtre `BasePopover` ouverte (ou qui a le focus) bloque les raccourcis sans Ctrl/Cmd, comme un champ de saisie.
- **Liste de la palette** : l'option surlignée est conservée (par clé) quand la liste se recalcule sans changement de recherche (synchronisation de la note ouverte).
- Tests ajoutés : `ShortcutRow.spec.ts`, `useCommandPalette.spec.ts`, `useShortcutSettings.spec.ts`, et tests de non-régression pour chaque correctif.
- **Dispositions non latines** (russe, grec, hébreu…) : avec Ctrl, Cmd ou Alt, une touche qui produit un seul caractère hors ASCII (`л` pour Ctrl+K) est lue par sa position physique (`event.code`), comme le fait CodeMirror : Ctrl+K, Ctrl+E ou Ctrl+P ne sont plus avalés sans effet. Un caractère tapé volontairement avec AltGr (`ś`, `€`) reste une saisie. Tests ajoutés à `key_bindings.spec.ts`.
- **Enregistreur de raccourci** : les répétitions d'une touche maintenue (`event.repeat`) et les frappes d'une composition IME sont ignorées (maintenir Ctrl+K n'enregistre plus `mod+k mod+k`). Tests dans `ShortcutRecorder.spec.ts`.
- **Raccourcis enregistrés revérifiés** : un remplacement stocké sur l'appareil qui ne respecte plus les règles du contexte de sa commande (par exemple `enter` seul, ou une touche sans modificateur dans l'éditeur) est ignoré et les raccourcis par défaut s'appliquent (helper `usableOverride` dans `web/src/helpers/shortcuts.ts`, utilisé par `bindingsOf` et `isCustomized`, qui prend désormais la commande). Tests dans `shortcuts.spec.ts` (helper et store).
