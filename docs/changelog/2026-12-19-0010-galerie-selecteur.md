# 2026-12-19

## Galerie de modèles dans le sélecteur, menu de « Nouvelle note » et commande de palette (#238)

Deuxième tranche de la galerie de modèles (SPEC §8.6, parapluie #236).

- **Sélecteur de modèles** (Ctrl/Cmd+T, bouton d'une note vide, « Nouvelle note »).
  - Après la note vide et les modèles de l'utilisateur viennent ceux de la galerie, regroupés par thème avec un intitulé (« Galerie · Travail et réunions »). Les modèles de l'utilisateur prennent alors l'intitulé « Mes modèles ».
  - La recherche floue porte sur toutes les entrées. Les flèches suivent l'ordre affiché (`helpers/template_choices.ts`).
  - Une entrée de la galerie a un aperçu. « Utiliser ce modèle » crée la note (titre, dates, tags, statut) sans copier le modèle dans le compte (`applyCatalogEntry` dans `useNoteTemplates`).
  - « Ajouter à mes modèles » copie l'entrée choisie. Les entrées déjà copiées sont marquées « Ajouté ».
  - Sans modèle personnel, le sélecteur montre directement la galerie. L'invitation à créer un modèle ne s'affiche plus que si la galerie est masquée.
  - La liste est maintenant dans `TemplateChoiceList.vue`.
- **Menu de « Nouvelle note »** (`NewNoteMenu.vue`).
  - Le bouton garde son comportement : une note vide directement sans modèle, sinon le sélecteur ouvert sur la note vide.
  - Une flèche au bout du bouton (« Créer à partir d'un modèle ») ouvre un menu. Il liste les modèles de l'utilisateur, chacun créant la note aussitôt, puis « Depuis la galerie… », qui ouvre le sélecteur sur la première entrée de la galerie (`openPicker(null, { startsOnGallery: true })`).
  - Sans modèle et sans galerie, le menu mène à la gestion des modèles.
- **Réglage « Proposer la galerie en créant une note »**, activé par défaut, dans Réglages › Notes, au-dessus de la galerie.
  - Il retire la galerie du sélecteur et du menu ; la galerie reste dans les réglages.
  - Il est gardé sur l'appareil, par utilisateur (`templates.showGallery.<id>` dans `localStorage`, `parseFlag` dans `helpers/preferences.ts`).
- **Commande de palette « Parcourir la galerie de modèles »** (`template.gallery`, sans raccourci par défaut, modifiable dans la liste des raccourcis). Elle ouvre `/settings/notes#template-gallery` et la galerie défile jusqu'à être visible.
- Suites de la relecture :
  - quand le menu de « Nouvelle note » ne peut pas utiliser un modèle (plus de carnet, modèle supprimé entre-temps, erreur de la base locale), le sélecteur s'ouvre avec le message (`openPicker(…, { errorKey })`) au lieu de rien dire ;
  - l'option surlignée du sélecteur défile pour rester visible ;
  - les intitulés des groupes sont masqués aux lecteurs d'écran, qui lisent le nom des groupes ;
  - « Ajouter à mes modèles » dans le sélecteur est annoncé, ou dit pourquoi il a échoué ;
  - le menu liste 8 modèles au plus, puis « Plus de modèles… » ouvre le sélecteur ;
  - relancer la commande de palette alors que la galerie est déjà affichée la ramène à l'écran.
- SPEC §8.6 complétée.

- Suites de la relecture :
  - la recherche du sélecteur trouve aussi les entrées de la galerie par les mots de leur description ou du nom de leur thème, comme la galerie des réglages (`galleryEntryMatches` dans `helpers/template_gallery.ts`) ; les correspondances sur le titre restent en tête ;
  - « Ajouter à mes modèles » dans le sélecteur ne fait qu'une copie sur un double clic, et l'annonce est relue quand on ajoute de nouveau la même entrée ;
  - la galerie vient à l'écran par `useAnchorScroll`, qui suit désormais aussi le changement d'ancre de l'adresse et accepte une demande de défilement répétée (`again`), au lieu d'un mécanisme à elle.

Vérifications :
- Vitest :
  - choix du sélecteur (groupes, ordre, recherche) ;
  - sélecteur avec la galerie (sans modèle personnel, recherche mêlée, utilisation sans copie, ajout, ouverture sur la galerie, galerie masquée) ;
  - menu de « Nouvelle note », commande de palette, réglage (valeur par défaut, mémorisation, bascule dans la galerie), `parseFlag`.
  - Les tests du sélecteur sans galerie gardent leur sens avec la galerie masquée.
  - Le test « Entrée sur la note vide » attend que la liste des notes suive : il échouait parfois sous charge.
- Playwright `e2e/template_gallery_picker.spec.ts` :
  - Ctrl/Cmd+T puis une entrée de la galerie : titre, statut et tag de la note, aucun modèle ajouté, note conservée après rechargement ;
  - menu de « Nouvelle note » puis galerie ;
  - réglage désactivé, conservé après rechargement, galerie absente du sélecteur ;
  - commande de palette.
- `e2e/templates.spec.ts` cherche le modèle « Meeting notes » de l'utilisateur sous « My templates », car la galerie en a un du même nom.
