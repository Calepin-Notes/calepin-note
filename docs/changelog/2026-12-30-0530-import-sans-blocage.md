# 2026-12-30 : gros imports sans figer l'écran

Issue #78.

- La lecture des fichiers importés rend la main au navigateur dès qu'elle a travaillé 12 ms (`web/src/helpers/pacer.ts`) : on peut continuer à écrire et à faire défiler pendant un gros import. Vaut aussi pour « Rattacher des images ».
- Pas de Web Worker, après mesure sur 5 000 notes : lire du Markdown prend 0,3 s en tout, et la conversion HTML, seule étape longue, demande un DOM qu'un worker n'a pas. Le reste du temps est l'écriture dans la base locale, qui ne bloque pas l'écran.
