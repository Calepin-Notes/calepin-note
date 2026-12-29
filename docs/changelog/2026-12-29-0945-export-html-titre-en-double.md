# 2026-12-29 09:45 : export HTML, le titre n'apparaît plus deux fois (#23)

L'export HTML d'une note met son titre en tête du document. Une note dont le texte commence déjà par `# <titre>` (c'est le cas de beaucoup de modèles) l'affichait deux fois.

- **Titre non répété** : quand le texte commence par un titre de niveau 1 identique à celui de la note, le document garde celui du texte. La comparaison ignore la mise en forme et la nature des espaces (`# Bilan *2026*` vaut « Bilan 2026 »).
- Dans tous les autres cas rien ne change : autre titre, titre de niveau 2, texte ou image placés avant.
- Vaut pour l'export d'une note et pour celui d'un carnet en HTML.

Fonction ajoutée : `startsWithTitle()` dans `web/src/helpers/html_document.ts`.
