# Un seul endroit pour le contexte de vos projets

Vos agents IA écrivent des plans, des décisions et des recherches. Rangés dans des fichiers `ai-plan.md` ou `todo.md`, ils restent dans un dépôt et se perdent d'une session à l'autre. Rangés dans Calepin Notes (SPEC §8.7, §10), ils sont au même endroit pour tous vos agents et tous vos projets : ce qu'un agent écrit dans un dépôt est là pour le suivant, dans un autre.

La version anglaise de cette page est `docs/agent-context.en.md`. Les deux sont affichées dans l'application, page **Aide**, selon la langue de l'interface.

## La convention : un carnet par projet, une étiquette par type de note

- **Un carnet par projet.** L'agent y cherche avant de commencer et y écrit ce qu'il apprend. L'outil `search_notes` se limite à un carnet, par son nom.
- **Une étiquette par type de note** : `plan`, `décision`, `recherche`, `passation`, `contexte`. L'agent retrouve ainsi « les décisions du projet » en un appel.
- **Le statut** dit où en est le travail : *actif* pendant qu'il se fait, *terminé* à la fin, *en attente* quand l'agent a une question.

Rien n'est imposé : c'est une façon de ranger, que vous pouvez adapter.

## 1. Créez le carnet du projet

Créez un carnet au nom du projet dans la barre latérale. L'assistant de premier lancement le fait aussi, avec la structure « Projet avec un agent IA ».

Ajoutez-y une note « Contexte du projet » à partir du modèle du même nom (galerie de modèles, thème **Agents IA**) : ce qu'est le projet, où sont les choses, les conventions, ce qu'il ne faut pas toucher. C'est la première note que lit un agent.

## 2. Donnez la règle à vos agents

Ouvrez **Réglages › IA et agents**, section « Contexte de projet pour vos agents », choisissez le carnet et la langue, puis copiez la règle dans le fichier d'instructions du dépôt (`CLAUDE.md`, `AGENTS.md`…). Elle a cette forme :

```
## Notes du projet dans Calepin Notes

Les plans, décisions, recherches et passations de ce projet sont gardés dans Calepin Notes…

- Carnet de ce projet : "Mon site", identifiant `0190a4b2-…`. …
```

La règle est proposée en français ou en anglais, au choix. Elle donne l'identifiant du carnet : elle reste juste si vous renommez le carnet, ou si deux carnets portent le même nom. Elle ne contient aucun jeton : vous pouvez la versionner. Chaque dépôt a la sienne, avec son carnet ; un même carnet peut servir à plusieurs dépôts d'un même projet. Le carnet et la langue choisis sont retenus sur cet appareil.

## 3. Laissez les agents écrire dans le carnet

Les modèles de la galerie, thème **Agents IA**, portent chacun un bloc `<!-- agent: … -->` qui dit à l'agent comment remplir la note :

| Modèle | Quand |
|---|---|
| Contexte du projet | une fois par projet, tenu à jour |
| Plan d'implémentation | avant un travail, relu par vous |
| Notes de recherche | après une exploration : ce qui a été lu, ce qui est établi, ce qui reste incertain |
| Passation de session | en fin de session : fait, en cours, prochaine étape |
| Tâche pour un agent | quand vous rédigez vous-même le brief |

Ajoutez à vos modèles ceux dont vous vous servez : un agent ne voit que vos modèles, par `list_templates`.

## 4. Reprenez dans un autre dépôt, avec un autre agent

Dans un autre dépôt, ou avec un autre agent connecté au même compte, la demande est la même :

> Cherche dans le carnet « Mon site » les décisions et la dernière passation, puis continue à partir de là.

Vous suivez ce que lisent et écrivent les agents dans le panneau « Agents IA » de la barre latérale ; les notes qu'un agent a écrites sont marquées comme non lues.

## Conseils

- Une note par sujet : une décision par note, une recherche par question.
- Relisez ce que les agents écrivent : une note fausse trompe tous les agents suivants.
- Un jeton en lecture seule suffit à un agent qui ne doit que consulter le contexte.
- Ne mettez ni mot de passe ni clé dans une note lue par des agents.
