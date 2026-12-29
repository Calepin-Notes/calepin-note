# 2026-12-29 10:15 : écrire une variable telle quelle dans un modèle (#39)

Une variable comme `{{date}}` était toujours remplacée : un modèle qui explique les modèles perdait ses exemples.

- **`\{{date}}` écrit `{{date}}`** : la barre oblique inverse disparaît, la variable reste. Vaut pour `date`, `time`, `datetime` (avec ou sans format) et `title`, dans le contenu comme dans le titre de l'en-tête, avec ou sans guillemets.
- **Une seule barre est retirée** : `\\{{date}}` écrit `\{{date}}`, pour documenter la syntaxe elle-même.
- **Ailleurs, rien ne change** : une barre oblique devant autre chose qu'une variable connue (`\{{auteur}}`, `\frac`, `C:\notes`) est gardée.
- **Modèles existants** : même résultat qu'avant, sauf si une barre oblique inverse précède déjà une variable (`C:\notes\{{date}}`), qui est maintenant lue comme un échappement. Aucun modèle de la galerie ni du contenu de départ n'est concerné.
- **« Enregistrer comme modèle »** copie toujours la note telle quelle : ses `{{date}}` sont des variables, ses `\{{date}}` restent littéraux.
- Aide des modèles (français et anglais) et SPEC §8.6 complétées.

Fichiers : `shared/src/helpers/note_template.ts`, `web/src/helpers/template_syntax.ts`, `web/src/locales/*/templates.json`.
