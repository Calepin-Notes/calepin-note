# Import des images : texte alternatif, exports réimportés, dossiers parents (2026-12-30)

Suites de l'import des images (issue #143).

- Le texte alternatif d'origine est gardé (Markdown et HTML), taille comprise (`w:320 Mon chat`). Le marqueur d'une image manquante le porte aussi : `<!-- image: photo.png alt="Mon chat" -->`. Les marqueurs des imports précédents restent lus.
- Une référence `attachment:<id>` retrouve son image sous `attachments/<id>/` dans l'archive choisie, sinon parmi les images du compte.
- Un nom seul (`photo.png`), `./…` et `../…` ne désignent plus que l'endroit écrit : une image du même nom dans un dossier parent n'est plus prise à la place de celle qui manque. Un chemin par un dossier (`images/a.png`) ou commençant par `/` est toujours cherché depuis les dossiers au-dessus.
- « Rattacher des images » retrouve une note renommée ou déplacée par sa date de création et ses images manquantes, si une seule note convient.
- Une image n'est plus envoyée, ni abandonnée après huit essais, tant que sa note attend dans la file de synchronisation (`waitingNoteDelay` dans `web/src/helpers/attachment_upload.ts`).
