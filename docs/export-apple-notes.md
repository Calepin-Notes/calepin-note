# Exporter ses notes de l'app Notes (macOS)

L'app Notes d'Apple n'a pas d'export exploitable (seulement du PDF, note par note). Le script `scripts/export-apple-notes.js` écrit vos notes dans un dossier de fichiers HTML que Calepin Notes sait importer (**Réglages › Import › Choisir un dossier**). L'app elle-même ne contient rien de spécifique à Apple : l'importeur dédié reste reporté (SPEC §8.10 bis).

## Utilisation

Le plus simple : dans l'application ouverte sur le Mac, **Réglages › Import › Importer depuis Notes d'Apple** donne le script à télécharger et la commande à copier.

À la main, sur le Mac, dans le Terminal, depuis le dépôt (ou après avoir copié le seul fichier `export-apple-notes.js`) :

```bash
osascript -l JavaScript scripts/export-apple-notes.js ~/Desktop/notes-export
```

Au premier lancement, macOS demande : « Terminal souhaite contrôler Notes ». Acceptez. En cas de refus (erreur `-1743`), rétablissez l'autorisation dans **Réglages Système › Confidentialité et sécurité › Automatisation**, en cochant Notes sous Terminal.

Pour laisser un dossier de côté (et ses sous-dossiers), ajoutez `--skip` autant de fois que nécessaire :

```bash
osascript -l JavaScript scripts/export-apple-notes.js ~/Desktop/notes-export --skip "Archives" --skip "Brouillons"
```

Le script n'installe rien, ne modifie aucune note et n'envoie rien sur le réseau. Il affiche à la fin le nombre de notes exportées et ce qui a été laissé de côté. Avec plusieurs milliers de notes, comptez quelques minutes.

Ensuite, dans Calepin Notes : **Réglages › Import › Choisir un dossier**, puis sélectionnez `notes-export`. Sur un téléphone, compressez d'abord le dossier en `.zip` et utilisez « Choisir des fichiers ».

## Ce qui est écrit

```
notes-export/
  Recettes/
    Tarte aux pommes.html
    Tarte aux pommes.assets/
      image-1.png
  Travail/
    Projets/
      Feuille de route.html
```

- Un dossier par dossier de Notes, imbriqué comme dans Notes : ils deviennent des carnets imbriqués. Avec plusieurs comptes (iCloud, « Sur mon Mac »…), un dossier par compte au premier niveau.
- Un fichier `.html` par note : titre dans `<title>`, dates dans `<meta name="created">` et `<meta name="modified">` (ISO 8601), puis le contenu tel que Notes le fournit. La date de modification du fichier est aussi celle de la note.
- Les images intégrées à une note sont enregistrées à côté, dans `<note>.assets/`, et la note y fait référence. L'import les reprend comme pièces jointes de la note, à condition de choisir le dossier exporté entier (« Choisir un dossier ») : avec les seuls fichiers `.html`, les images restent à l'état de commentaire `<!-- image: … -->`. « Rattacher des images » les ajoute après coup aux notes déjà importées (voir `docs/import.md`).
- Deux notes de même titre dans un dossier : `Titre.html`, `Titre (2).html`…

## Ce qui n'est pas exporté

- Le dossier « Suppressions récentes ». Il est reconnu par son nom dans une vingtaine de langues ; si votre Mac est dans une autre langue, ajoutez `--skip "<nom du dossier>"`, sinon les notes supprimées seraient exportées.
- Les notes verrouillées : leur nom est listé à la fin. Déverrouillez-les dans Notes (ou retirez le verrou) puis relancez.
- Les pièces jointes autres que les images intégrées (PDF, documents scannés, dessins, enregistrements audio) : seul leur nombre est indiqué.
- Les étiquettes (`#tag`) restent dans le texte ; les notes partagées sont exportées comme les autres.
- Les cases à cocher : leur état (cochée ou non) ne semble pas transmis par Notes au script ; elles arrivent alors en listes simples. Point à confirmer sur votre Mac.

## Vérification

Les fonctions pures du script (noms de fichiers, document HTML, extraction des images, chemins des dossiers) sont testées sur toute plateforme par `scripts/export-apple-notes.test.mjs` (`pnpm test`). Les appels à l'app Notes et au système de fichiers ne tournent que sur un Mac : ils ne sont pas couverts par la CI et se valident à la main, en comparant un dossier exporté avec Notes.
