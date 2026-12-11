# Planifier avec votre agent

Une façon concrète de travailler avec un agent IA dans Calepin Notes (SPEC §8.7, §8.9) : vous planifiez une tâche avec lui **dans une note**, puis il travaille **à partir de cette note**. La note est le lieu commun : chacun la lit et y écrit, et vous voyez ce que fait l'agent.

La version anglaise de cette page est `docs/plan-with-your-agent.en.md`. Les deux sont affichées dans l'application, page **Aide**, selon la langue de l'interface.

## Connecter votre agent

Calepin Notes a un serveur MCP (Model Context Protocol) : un agent IA muni d'un jeton d'accès peut chercher, lire, créer et modifier vos notes. Sans jeton, aucun agent n'accède à rien.

1. Ouvrez **Réglages › Agents IA** et créez un jeton. L'assistant de premier lancement le fait aussi, à l'étape « Connectez votre agent IA ».
2. Copiez la commande affichée et lancez-la dans un terminal. Pour Claude Code, elle a cette forme :

   ```
   claude mcp add --transport http calepin-notes https://votre-serveur/mcp --header "Authorization: Bearer cpn_…"
   ```

3. Démarrez votre agent. À son premier appel, il apparaît comme connecté.

Le secret d'un jeton n'est affiché qu'une fois, à sa création. Un jeton se révoque à tout moment dans **Réglages › Agents IA** ; un jeton en lecture seule ne permet que de chercher et de lire.

## 1. Demandez un plan, dans une note

Dites à votre agent ce que vous voulez, et demandez un plan plutôt que le travail lui-même :

> Crée une note à partir du modèle « Plan d'implémentation » pour : ajouter une page de contact à mon site. Remplis les exigences, l'état actuel et les phases. Ne modifie rien d'autre pour l'instant.

Le modèle « Plan d'implémentation » est créé par l'assistant de premier lancement. Il contient un bloc d'instructions destiné aux agents :

```
<!-- agent: écris le plan avant tout changement… -->
```

L'agent qui crée une note à partir du modèle reçoit ces instructions ; la note créée ne les contient pas. Vous pouvez les modifier dans **Réglages › Modèles**.

## 2. Relisez et annotez le plan

La nouvelle note apparaît dans votre liste, marquée comme non lue parce qu'un agent l'a écrite. Ouvrez-la et appropriez-vous-la :

- corrigez une exigence, retirez une phase, réordonnez les étapes ;
- écrivez vos remarques sous « Notes de relecture » ;
- laissez le statut sur *actif* tant que le plan se discute.

Vos modifications et celles de l'agent sont synchronisées comme n'importe quelle note. Si vous modifiez tous les deux le même passage au même moment, la version de l'agent n'écrase pas la vôtre : une copie de conflit est gardée.

## 3. Laissez l'agent travailler à partir de la note

Quand le plan vous convient :

> Travaille à partir de la note « Plan : page de contact ». Suis les phases dans l'ordre, coche chaque étape une fois finie et passe le statut à terminé à la fin.

Pendant qu'il travaille, vous le suivez dans l'application :

- la note clignote dans la liste quand l'agent la lit ou y écrit ;
- le panneau « Agents IA » de la barre latérale liste ses dernières actions ;
- les étapes cochées apparaissent dans la note, et son statut passe d'*actif* à *terminé* ;
- la note est marquée comme non lue chaque fois que l'agent y a écrit ;
- l'historique de la note garde chaque version, avec son auteur.

## Conseils

- Un plan par tâche : un plan court est relu, un plan long est survolé.
- Un plan qui a beaucoup changé mérite une seconde relecture avant le début du travail.
- Pour une tâche répétée, créez votre propre modèle avec son bloc `<!-- agent: … -->`.
- La note d'exemple « Planifier avec votre agent », créée par l'assistant, reprend ces étapes ; vous pouvez la supprimer.
