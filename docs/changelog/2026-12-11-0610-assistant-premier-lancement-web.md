# 2026-12-11

## Assistant de premier lancement, côté web (#82, #34, #84, #80)

- **Objet** : SPEC §8.9 (« création de carnets de départ, connexion d'un agent IA, courte visite. Relançable depuis l'aide ») et §8.6 (« modèles et carnets de départ fournis, au contenu rédigé par nous »). La marque sur le compte (`onboardingCompleted`, `PATCH /api/account`) est décrite dans `2026-12-11-0600-assistant-premier-lancement-serveur.md`.

### Quand il s'ouvre

- Une fenêtre modale en cinq étapes, ouverte **une seule fois par compte**, à la première entrée sur l'écran des notes **après l'étape « Personnalisez »** (`needsOnboarding` : `themeStepSeen && onboardingCompleted === false`).
- Un compte dont l'adresse n'est pas vérifiée ne la voit donc pas encore (il n'a pas passé l'étape du thème). Un profil sans le champ (profil mis en cache par une version précédente, serveur plus ancien) est traité comme un compte existant : l'assistant ne s'ouvre pas.
- « Passer la configuration » ou la fin de l'assistant enregistrent la marque sur le compte par le même chemin que l'étape du thème : affichée tout de suite, gardée sur l'appareil (`account.pendingUpdate.<id>`) et renvoyée tant que le serveur ne l'a pas prise (hors ligne compris).
- Échap ferme sans répondre : rien n'est enregistré, l'assistant revient au prochain chargement.

### Étapes

1. **Bienvenue** : ce que proposent les étapes suivantes.
2. **Choisissez une structure de départ** (#34) : cartes à cocher (icône, titre, description, carnets, tags en pastilles de couleur, modèles), plusieurs possibles. « Projet avec un agent IA » demande un « Nom du carnet » une fois cochée.
3. **Connectez votre agent IA** (#82) : crée **un** jeton MCP (« Mon premier agent », lecture et écriture) et affiche la commande Claude Code prête à coller, avec son bouton de copie. Le jeton vit dans le store : revenir sur l'étape ou rouvrir l'assistant ne crée jamais un second jeton. L'étape affiche « Votre agent est connecté » au premier appel fait avec ce jeton (signal `agent_activity` ou ligne d'activité tirée). Hors ligne, elle s'affiche comme indisponible et laisse continuer ; un jeton du même nom déjà présent renvoie vers Réglages › Agents IA.
4. **Planifiez avec votre agent** (#84) : explication en trois temps, case « Ajouter la note d'exemple et le modèle “Plan d'implémentation” » (cochée), lien vers le guide.
5. **Une courte visite** : « Commencer la visite » ou « Terminer sans la visite ».

Rien n'est créé avant la fin : le contenu de départ est écrit en une transaction locale quand on quitte la dernière étape.

### Contenu de départ

- Données dans `web/src/onboarding/starter_{fr,en}.ts` (textes rédigés par nous, syntaxe des modèles de la phase 6 : en-tête, `{{date}}`, bloc `<!-- agent: … -->`), créées **dans la langue de l'interface** :

| Structure | Carnets | Tags | Modèles |
| --- | --- | --- | --- |
| Développement produit | Produit › Fonctionnalités, Bugs, Décisions, Notes de version | fonctionnalité, bug, décision | Rapport de bug, Spécification de fonctionnalité, Compte rendu de décision (ADR) |
| Apprentissage et recherche | Apprentissage, Recherche, Outils | lecture, concept, à revoir | Note de lecture, Note de concept |
| Journal quotidien | Journal › année en cours | journal | Rapport du jour (date dans le titre) |
| Projet avec un agent IA | « nom du projet » › Design, Pages | agent, brief | Tâche pour un agent, Spécification de page |
| Exemple de travail avec un agent (étape 4) | (carnet par défaut) | plan | Plan d'implémentation, et la note « Planifier avec votre agent » |

- Écriture par le chemin central (`library.transact` : Dexie et file d'envoi dans la même transaction).
- **Rejouable sans doublon** (#38) : chaque élément a un identifiant déterministe (UUID v5 de sa clé, dans l'espace de l'identifiant du compte). Deux appareils qui terminent l'assistant hors ligne écrivent donc les mêmes lignes, que la synchronisation fusionne. Avant de créer, un élément déjà présent est réutilisé : par cet identifiant, puis par nom (carnet de même nom au même endroit, tag ou modèle de même nom, note de même titre dans le même carnet). Un élément supprimé définitivement est recréé sous un nouvel identifiant.
- `WriteTransaction.deletedIds(entité, ids)` : nouvelle lecture des lignes supprimées, pour ce dernier cas.

### Visite guidée (#80)

- `BaseAnchoredPopover` (`components/base/`, au catalogue `/design-system`) : `<dialog>` modal placé par notre propre calcul (`helpers/popover_position.ts`, aucune dépendance de positionnement), contrôle mis en évidence, centré quand le contrôle manque. Le focus entre dans la bulle et revient ensuite où il était, Échap passe la visite, compteur, titre et texte sont une zone annoncée aux lecteurs d'écran, les transitions respectent `prefers-reduced-motion`.
- Ordinateur et tablette, huit étapes : Nouvelle note, Nouveau carnet, Recherche, Statuts, Tags, Synchronisation, Agents IA, Réglages. L'étape « Agents IA » désigne le lien Réglages (le panneau d'activité n'existe pas pour un compte neuf).
- Téléphone, cinq étapes, avec changement de colonne : Nouveau carnet, Tags, Agents IA (barre latérale), puis Nouvelle note, Recherche (liste).
- Les contrôles portent `data-tour="…"`. Les colonnes repliées sont rouvertes au début de la visite.
- La visite n'a pas de marque propre : elle part de la dernière étape de l'assistant, ou de l'aide.

### Aide

- Route `/help` (page **Aide**), lien dans le pied de la barre latérale : « Relancer l'assistant de premier lancement », « Relancer la visite », et le guide « Planifier avec votre agent ». Relancer ne retire pas la marque du compte.
- Palette de commandes : « Ouvrir l'aide », « Relancer l'assistant de premier lancement », « Relancer la visite ».
- Guide : `docs/plan-with-your-agent.md` (français) et `docs/plan-with-your-agent.en.md` (anglais), chargés à la demande et affichés dans la page Aide selon la langue ; les liens « En savoir plus » et « Lire le guide » de l'assistant y mènent (nouvel onglet). Mention ajoutée au `README.md`.

### Fichiers

- Créés :
  - `web/src/onboarding/` : `starter_content.ts`, `starter_fr.ts`, `starter_en.ts`, `guides.ts` ;
  - `web/src/helpers/` : `starter_plan.ts`, `onboarding_wizard.ts`, `tour.ts`, `popover_position.ts` ;
  - `web/src/stores/` : `onboarding.ts`, `tour.ts` ;
  - `web/src/composables/` : `useOnline.ts`, `useAppLocale.ts`, `useAgentGuide.ts` ;
  - `web/src/components/base/` : `BaseAnchoredPopover.vue`, `BaseProgress.vue` ;
  - `web/src/components/onboarding/` : `OnboardingWizard.vue`, `StepWelcome.vue`, `StepStructures.vue`, `StructureCard.vue`, `StepAgent.vue`, `StepPlan.vue`, `StepTour.vue`, `GuideLink.vue`, `AppTour.vue` ;
  - `web/src/pages/app/HelpPage.vue`, `web/src/pages/dev/DesignGuidanceSection.vue` ;
  - `web/src/locales/{fr,en}/` : `onboarding.json`, `tour.json`, `help.json` ;
  - `web/src/test/onboarding.ts`, `web/e2e/onboarding.spec.ts`, `web/e2e/axe.ts` ;
  - `docs/plan-with-your-agent.md`, `docs/plan-with-your-agent.en.md`.
- Modifiés : `helpers/account_update.ts`, `helpers/cached_user.ts`, `helpers/agent_activity.ts`, `stores/auth.ts`, `stores/agents.ts`, `db/writes.ts`, `commands/app_commands.ts`, `composables/useCommands.ts`, `router/index.ts`, `components/app/AppShell.vue`, `components/sidebar/AppSidebar.vue`, `components/base/BaseDialog.vue` (taille `medium`), `components/notes/TagChip.vue`, les six contrôles ancrés de la visite, `pages/dev/DesignSystemPage.vue`, `locales/{fr,en}/commands.json` et `design.json`, `e2e/session.ts` (`skipOnboarding`), `e2e/auth.spec.ts`, `e2e/accessibility.spec.ts`.

### Tests

- Vitest : données de départ (parité fr/en, modèles valides, bloc agent), plan d'écriture (création, rejeu, deux appareils, contenu existant, suppression définitive), stores `onboarding` et `tour`, composants de l'assistant et de la visite, page Aide, `BaseAnchoredPopover`, `BaseProgress`, helpers et composables.
- Playwright (`web/e2e/onboarding.spec.ts`) : parcours complet avec un vrai appel MCP (carnets, tags, modèles et note présents après rechargement et sur un second appareil), « Passer la configuration », Échap, relance depuis l'aide et la palette, visite (suivant, retour, passer, Échap), téléphone, contrôles axe à chaque étape.
