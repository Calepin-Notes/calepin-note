# 2026-12-28 : confort de lecture de la page de partage (#331)

- Page publique d'une note (`/s/:slug`) : le texte de la note est à 16 px (il était à 14 px, la taille d'interface de l'app). La taille du texte dans l'app ne change pas.
- Pied de page : « Partagé avec … » et le symbole mènent au site (`brand.domain`), en français sur `/fr/` quand la page est en français. Zone tactile de 44 px.
- Titre de l'onglet : « <note> · <marque> », y compris pour un lien introuvable.
- Fichiers créés : `web/src/helpers/site_link.ts` et son test.
