# 2026-12-16 — Application de bureau : mode présentation

Phase 14 (SPEC §8.10), issue #110.

## Comportement

- Nouvelle commande `note.present` (« Présenter la note »), dans l'application de bureau seulement : Cmd+Maj+P (Ctrl+Maj+P ailleurs) ou la palette. Active quand une note est ouverte ; le brouillon est enregistré, puis la note s'affiche en diapositives sur toute la fenêtre.
- Découpage aux titres : une diapositive commence à chaque titre `#` ou `##` de premier niveau (ATX ou souligné). Les titres `###` et plus restent dans leur diapositive ; un titre dans un bloc de code, une citation ou une liste ne coupe pas. Le texte avant le premier titre forme sa propre diapositive, les diapositives vides sont ignorées. Une note sans titre donne une seule diapositive.
- Chaque diapositive est rendue comme l'aperçu (code coloré, maths, diagrammes, images jointes), en grands caractères. Une modification de la note faite ailleurs (autre fenêtre, synchronisation) s'affiche aussitôt.
- Clavier : flèche droite ou bas, Espace, Entrée, Page suivante avancent ; flèche gauche ou haut, Retour arrière, Page précédente reculent ; Début et Fin vont à la première et à la dernière ; Échap revient à la note, ouverte dans l'écran des notes. Les touches tenues avec Cmd, Ctrl ou Alt sont laissées à l'application, et Entrée ou Espace sur un bouton ou un lien qui a le focus le déclenchent sans changer de diapositive. Des boutons précédent / suivant / quitter et le compteur « 2 / 5 » sont en bas, avec le titre de la note.
- Liens d'une diapositive : un lien vers une note quitte la présentation et ouvre cette note ; un lien interne (`#titre`, note de bas de page) ne fait rien (sa cible peut être sur une autre diapositive) ; un lien web s'ouvre comme ailleurs dans l'application. Les cases de tâche ne se cochent pas.
- Pendant la présentation, l'en-tête (compte, langue, déconnexion), le lien d'évitement et les bandeaux (vérification d'e-mail, problème de synchronisation) sortent de la page : Tab n'atteint jamais un contrôle caché derrière. Ils reviennent en quittant.
- Route `/present/:id` (sous la mise en page connectée, même session locale) ; `?slide=` garde la diapositive affichée, donc un rechargement reste dessus. Note vide ou introuvable : un message et un bouton de retour aux notes.
- Plein écran : la fenêtre passe en plein écran pendant la présentation (espace dédié sur macOS) et en sort à la fin, sauf si elle y était déjà. Une présentation fermée avant que le plein écran soit en place (Échap immédiat) le retire aussitôt. Nouvelle permission `core:window:allow-set-fullscreen` pour la fenêtre principale seulement (savoir si elle est en plein écran vient de `core:default`). Dans un navigateur, la route utilise l'API Fullscreen si le navigateur l'accepte ; la commande n'y est pas proposée.

## Fichiers

- Créés : `web/src/markdown/slides.ts` (découpage), `web/src/helpers/presentation.ts` (route, touches, position), `web/src/helpers/full_screen.ts` (plein écran Tauri ou navigateur), `web/src/composables/usePresentation.ts`, `web/src/pages/app/PresentationPage.vue`, `web/src/components/presentation/PresentationSlide.vue`, `web/src/locales/{fr,en}/presentation.json`, leurs tests, `web/src/composables/useCommands.desktop.spec.ts`, `web/e2e/presentation.spec.ts`.
- Modifiés : `web/src/commands/app_commands.ts`, `web/src/composables/useCommands.ts`, `web/src/router/index.ts`, `web/src/pages/app/HomePage.vue`, `web/src/locales/index.ts`, `web/src/locales/{fr,en}/commands.json`, `web/src/styles/main.css` (`.presentation-slide`), `desktop/scripts/tauri_config.mjs` et son test, `desktop/README.md`, `CLAUDE.md`.
