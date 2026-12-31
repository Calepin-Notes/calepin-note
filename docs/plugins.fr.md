# Écrire un plugin

*[English version](plugins.md)*

Un plugin ajoute des fonctions à l'application de bureau : des commandes et leurs raccourcis, des entrées dans la palette, des extensions de l'éditeur, une syntaxe Markdown, des boutons, des actions de menu, des sections dans la barre latérale. C'est un dossier local, avec un `manifest.json` et un module JavaScript. Les plugins ne fonctionnent que dans l'application de bureau, pas dans le navigateur.

> **Un plugin peut tout ce que peut l'application** : lire et modifier vos notes, agir sur votre compte, lire les clés de votre assistant IA. N'activez que du code que vous avez écrit ou en qui vous avez confiance. Ce n'est pas une barrière de sécurité : l'accord que vous donnez en l'activant, si.

Deux plugins d'exemple sont dans [`examples/plugins/`](../examples/plugins/) : [Surligneur et Statistiques](#les-deux-exemples).

## Installer un plugin

1. **Réglages › Plugins › Ouvrir le dossier des plugins**. C'est le sous-dossier `plugins/` du dossier de l'application, où `<identifiant>` est l'identifiant de l'application :
   - `~/Library/Application Support/<identifiant>/plugins/` sur macOS ;
   - `%APPDATA%\<identifiant>\plugins\` sur Windows ;
   - `~/.config/<identifiant>/plugins/` sur Linux.
2. Copiez-y le dossier du plugin. Le nom du dossier doit être l'`id` de son manifeste.
3. **Actualiser**, puis activez le plugin et confirmez.
4. **Recharger l'application** : les plugins s'exécutent au démarrage.

Activer un plugin approuve **l'empreinte de ses fichiers** (SHA-256 de tous les chemins et de leur contenu). Si un fichier change, s'ajoute ou disparaît ensuite, le plugin reste désactivé jusqu'à ce que vous l'activiez de nouveau. Il en va de même quand vous modifiez votre propre plugin : chaque modification demande un nouvel accord, puis un rechargement.

États affichés dans Réglages › Plugins :

| État | Ce qu'il veut dire |
| --- | --- |
| Désactivé | Jamais activé, ou désactivé par vous. |
| Actif après rechargement | Activé : il s'exécutera au prochain démarrage. |
| Actif | Il s'est exécuté à ce démarrage. |
| Actif, sans sa feuille de style | Son `styles` n'a pas pu être chargé. |
| Démarrage trop long | `activate` a pris plus de 10 s : les plugins suivants ne l'ont pas attendu. |
| Échec : … | `activate` (ou l'import du module) a levé une erreur, dont le message est affiché. |
| Ses fichiers ont changé | À réactiver après vérification. |
| Demande la version … | `minAppVersion` est plus récente que l'application. |
| Pas un plugin : … | Manifeste absent ou invalide, avec la raison. |

## Le manifeste

`plugins/<id>/manifest.json` :

```json
{
  "id": "highlight",
  "name": "Surligneur",
  "version": "1.0.0",
  "description": "Facultatif",
  "author": "Facultatif",
  "main": "main.js",
  "styles": "styles.css",
  "minAppVersion": "0.1.0"
}
```

| Champ | Règle |
| --- | --- |
| `id` | Obligatoire. Minuscules, chiffres et tirets, 64 caractères au plus, identique au nom du dossier. |
| `name`, `version` | Obligatoires, non vides. |
| `description`, `author` | Facultatifs, affichés dans les réglages. |
| `main` | Le module d'entrée, `main.js` par défaut. Chemin relatif, dans le dossier. |
| `styles` | Facultatif : une feuille de style ajoutée après celles de l'application. |
| `minAppVersion` | Facultatif : version minimale de l'application (`1`, `1.2` ou `1.2.3`). |

Le dossier tient en 1000 fichiers et 50 Mo au plus. Il ne contient que des fichiers et des dossiers (pas de lien symbolique). Les fichiers dont le nom commence par un point sont ignorés et ne sont pas servis.

## Le module d'entrée

`main` est un module ES dont l'export par défaut reçoit l'API :

```js
// @ts-check
/** @param {import('../calepin-plugin').PluginApi} api */
export default function activate(api) {
  api.commands.register({ id: 'hello', label: 'Dire bonjour', run: () => api.ui.notify('Bonjour !') })
}
```

- `activate` est appelée **une fois**, au démarrage de chaque fenêtre (la fenêtre principale, présentation comprise, et chaque fenêtre de note). Elle peut être `async`.
- Les plugins s'exécutent l'un après l'autre par ordre d'`id`, puis vient le `init.js` de l'utilisateur. Le suivant attend la fin d'`activate`, ou 10 s au plus.
- Une erreur levée dans `activate` marque le plugin en échec. Ce qu'il a déjà enregistré reste en place, et l'application continue.
- Un module peut en importer d'autres de son dossier (`import { x } from './x.js'`). Rien d'autre ne peut être chargé : pas de module d'un CDN, pas de fichier hors du dossier.
- Ce qu'enregistre un plugin reste en place jusqu'au prochain rechargement : il n'existe pas de désenregistrement.

Le `init.js` de l'utilisateur (Réglages › Fichiers personnalisés) reçoit la même API quand il a un export par défaut, sous l'identité `init.js`.

Chaque `id` ci-dessous suit la règle du manifeste (minuscules, chiffres, tirets) et doit être unique dans le plugin. Un libellé est du texte brut, coupé à 80 caractères. Ce que reçoit l'API est vérifié tout de suite : un objet invalide lève une `TypeError` dans `activate`.

## L'API

### Commandes

```js
api.commands.register({
  id: 'wrap',
  label: 'Surligner la sélection',
  bindings: ['mod+shift+h'],
  enabled: () => api.editor.view() !== null,
  run: () => { /* … */ },
})
```

- La commande apparaît dans la palette (Cmd/Ctrl+K) sous son libellé, et dans Réglages › Raccourcis clavier, où l'utilisateur peut changer ses raccourcis. Son identifiant complet est `plugin.<id du plugin>.<id>`.
- `bindings` sont les raccourcis par défaut, dans la syntaxe de l'application :
  - `mod` est Cmd sur macOS et Ctrl ailleurs ;
  - les modificateurs sont `ctrl`, `alt` et `shift` ;
  - une séquence s'écrit avec une espace : `g k`.
- Un raccourci déjà pris par l'application, ou par un plugin dont l'id passe avant, est retiré : la commande reste dans la palette, sans ce raccourci. Entrée ou Tab seuls sont refusés, de même qu'Alt+F10, qui mène aux barres d'outils de l'éditeur.
- `enabled` dit si la commande peut s'exécuter maintenant. Si elle lève une erreur, la commande est désactivée pour la session.

### Sources de la palette

```js
api.palette.registerSource({
  id: 'snippets',
  name: 'Extraits',
  items: () => [{ id: 'date', label: 'Date du jour' }],
  choose: (itemId) => { /* … */ },
})
```

- `items()` est lue à chaque ouverture de la palette, et doit rendre sa liste tout de suite (pas de promesse). La liste est coupée à 200 entrées ; une entrée listée deux fois sous le même id n'apparaît qu'une fois.
- Les entrées sont filtrées par la recherche de la palette et affichées avec `name`.

### Éditeur

```js
const { Decoration, MatchDecorator, ViewPlugin } = api.codemirror.view
api.editor.registerExtension(/* une extension CodeMirror 6 */)
const view = api.editor.view() // EditorView de la note ouverte, ou null
```

- Une extension doit être construite avec les modules de l'application, passés dans `api.codemirror` : `state`, `view`, `commands`, `language`, `autocomplete`. Une extension construite avec une autre copie de CodeMirror est refusée tout de suite.
- L'arbre syntaxique (`api.codemirror.language.syntaxTree`) coupe un très long paragraphe, de plus de 2 000 caractères, en plusieurs nœuds `Paragraph` voisins, pour que la frappe y reste rapide.
- L'extension s'applique aussi à l'éditeur déjà ouvert.
- Une extension peut ajouter des touches avec `api.codemirror.view.keymap`. Les raccourcis de l'application, ceux que l'utilisateur a changés compris, l'emportent toujours : une touche du plugin identique à l'un d'eux, qui en commence un ou qui commence par l'un d'eux est retirée, quelle que soit sa priorité, tant que le conflit dure. Réglages › Raccourcis clavier prévient l'utilisateur. Les touches qui ne sont pas des raccourcis (Tab, Entrée, flèches…) restent utilisables, mais pas pour commencer une séquence.
- `api.editor.view()` donne l'éditeur de la note ouverte dans cette fenêtre, pour lire le texte (`view.state.doc.toString()`) ou le modifier (`view.dispatch(…)`). C'est la seule façon pour un plugin de modifier une note.

### Markdown

```js
api.markdown.registerRule((md) => {
  md.inline.ruler.before('emphasis', 'highlight', highlight)
})
```

- La règle reçoit l'analyseur [markdown-it](https://github.com/markdown-it/markdown-it) (version 15) de l'application. Elle s'exécute après les règles de l'application.
- Elle s'applique à l'aperçu, à la présentation et à l'export HTML, mais jamais à la page publique d'une note partagée : un lecteur n'a pas vos plugins.
- Le HTML produit est nettoyé comme le HTML d'une note : pas de script, de style, de formulaire, ni d'attribut `on…`.
- Si une règle lève une erreur pendant un rendu, la note est rendue de nouveau sans les règles des plugins, et l'erreur est écrite dans la console. Une règle qui lève une erreur dès son installation est signalée par un avis, et les autres s'appliquent quand même.
- Le plan de la note, les titres de la palette et le découpage en diapositives lisent la syntaxe de l'application seule : un titre créé par une règle n'y apparaît pas.

### Interface

```js
api.ui.addHeaderButton({ id: 'stats', label: 'Statistiques', icon: 'hash', run: (note) => { /* … */ } })
api.ui.addNoteAction({ id: 'copy', label: 'Copier les statistiques', run: async (note) => { /* … */ } })
api.ui.addSidebarSection({ id: 'snippets', title: 'Extraits', items: () => [/* … */], choose: (itemId) => { /* … */ } })
api.ui.notify('Statistiques copiées.')
```

- **Bouton d'en-tête** : affiché dans l'en-tête de la note ouverte, avec `label` en info-bulle. Choisissez `icon` dans une liste fixe : `puzzle` (par défaut), `star`, `bookmark`, `calendar`, `clock`, `link`, `list`, `sparkles`, `wand`, `hash`, `file-text`, `zap`.
- **Action de note** : une entrée du menu d'actions de la note, absente pour une note à la corbeille. Le brouillon est enregistré avant l'appel.
- **Section de barre latérale** : repliable. `items()` est relue à chaque affichage ou dépliage (200 entrées au plus). Au clavier, sa liste est un seul arrêt de tabulation : les flèches, Début et Fin la parcourent, et taper le début d'un `label` va à cette entrée.
- **`notify(text)`** : un avis de quelques secondes, préfixé du nom du plugin. Texte brut, 200 caractères au plus. Un nouvel avis remplace le précédent.
- `note` est une copie figée : `{ id, title, body, notebookId, status, pinned }`. `body` est le texte en cours d'édition. Modifier cette copie ne change rien : pour modifier la note, passez par `api.editor.view()`.

### Langue et identité

- `api.locale()` renvoie la langue de l'application (`fr`, `en`), pour choisir les textes du plugin.
- `api.plugin` renvoie `{ id, name, version }`, tirés du manifeste.

## Erreurs

Ce qu'un rappel du plugin lève ou rejette (`run`, `items`, `choose`, `enabled`) est écrit dans la console avec l'id du plugin. Un avis « … n'a pas pu terminer cette action » s'affiche, et l'application continue. Pour signaler un échec à l'utilisateur, il suffit donc de lever une erreur ou de rejeter la promesse.

## Limites

Ce sont les limites de l'API, pas des protections : le code d'un plugin s'exécute dans la page de l'application.

- Pas de désenregistrement : ce qui est ajouté reste jusqu'au rechargement.
- L'API ne donne pas accès aux autres notes : seulement la note que l'application passe au plugin, et l'éditeur ouvert. Elle ne garantit pas qu'un plugin ne lit pas la base locale de l'application.
- Un `fetch` vers une autre origine que celles de l'application échoue : la politique de sécurité de la page le bloque. Ce n'est pas une protection : un plugin peut toujours charger une image de n'importe où, ou appeler les commandes natives de l'application, y compris celles qui parlent au serveur avec votre session (voir l'avertissement du début).
- Pour garder des données, utilisez `localStorage`. Il est partagé avec l'application : préfixez vos clés de l'id du plugin (`highlight:…`).
- Les textes de l'interface passent par vous : choisissez-les avec `api.locale()`.

## Types

[`examples/plugins/calepin-plugin.d.ts`](../examples/plugins/calepin-plugin.d.ts) décrit l'API avec les types de ce que chaque fonction accepte.

- **En JavaScript** : copiez ce fichier dans `plugins/`, à côté des dossiers des plugins, puis typez votre module avec JSDoc et `// @ts-check` (voir les exemples). Votre éditeur vérifie alors vos appels.
- **En TypeScript** : importez les types, puis compilez votre plugin en un module ES. Les types de CodeMirror et de markdown-it viennent de vos propres dépendances de développement (`@codemirror/state` et `@codemirror/view` 6, `markdown-it` 15). À l'exécution, construisez toujours vos extensions avec `api.codemirror`.

## Mise au point

- Lancez l'application en développement (`pnpm desktop:dev` depuis le dépôt), puis ouvrez l'inspecteur de la fenêtre (clic droit › Inspecter). Les erreurs des plugins y sont écrites avec leur id.
- Réglages › Plugins affiche l'échec d'`activate` avec son message.
- Après chaque modification : activez de nouveau le plugin (ses fichiers ont changé), puis rechargez.
- **Si l'application ne démarre plus à cause d'un plugin**, renommez son dossier ou déplacez-le hors de `plugins/`, puis redémarrez.

## Les deux exemples

Copiez un dossier de [`examples/plugins/`](../examples/plugins/) dans `plugins/`, puis activez-le. Ensemble, les deux exemples utilisent toute l'API.

**Surligneur** (`highlight`) :
- `==texte==` devient `<mark>texte</mark>` dans l'aperçu, la présentation et l'export, avec du Markdown permis à l'intérieur (règle Markdown) ;
- la même syntaxe est colorée dans l'éditeur, sauf dans le code, comme à l'aperçu (extension CodeMirror, arbre syntaxique lu avec `api.codemirror.language`, feuille `styles.css`) ;
- **Cmd/Ctrl+Maj+H** surligne la sélection, ou retire le surlignage (commande avec raccourci, `api.editor.view()`).
- Le contenu ne peut pas contenir de `=`, ni commencer ou finir par une espace.

**Statistiques** (`note-stats`) :
- un bouton d'en-tête donne le nombre de mots et de caractères, et le temps de lecture (230 mots par minute), dans un avis ;
- une action du menu les copie dans le presse-papiers ;
- une commande donne les mêmes chiffres pour le texte en cours d'édition ;
- la palette et une section de la barre latérale « Extraits » insèrent au curseur la date, l'heure, un séparateur ou une case à cocher ;
- les textes sont en français et en anglais (`api.locale()`).
- Les marques Markdown et le code sont comptés comme du texte.
