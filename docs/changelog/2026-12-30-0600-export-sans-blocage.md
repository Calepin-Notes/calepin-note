# 2026-12-30 : gros exports sans figer l'écran, progression affichée

Issue #22.

- La mise en page Markdown et la compression ZIP se font dans un Web Worker (`web/src/export/archive.worker.ts`, lancé par `archive_builder.ts`). Il fonctionne hors ligne (fichiers du worker dans le précache) et sans changement de la Content-Security-Policy. Quelle que soit la panne du worker, l'archive est faite sur le fil principal, comme avant.
- Le worker ne lit aucune image : il demande celles dont il a besoin, lues sur l'appareil ou téléchargées par le fil principal.
- L'export HTML d'un carnet affiche sa progression (« Export en cours… 12 sur 80 notes ») dans une notification, au plus une fois par seconde. La mise en page HTML reste sur le fil principal, car elle demande un DOM ; elle rend la main au navigateur entre deux notes (`web/src/helpers/pacer.ts`).
