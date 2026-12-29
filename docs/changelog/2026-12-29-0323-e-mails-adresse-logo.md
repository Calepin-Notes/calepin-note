# 2026-12-29 : e-mails transactionnels, adresse visible, logo et rendu clair (#334)

Les e-mails partagent `server/app/helpers/mail_layout.ts` ; ils changent tous ensemble.

- L'adresse du lien est écrite sous le bouton, à copier si le bouton ne marche pas.
- `<title>` repris du sujet, et texte d'aperçu masqué (le premier paragraphe) pour la boîte de réception.
- Logo du kit en haut de l'e-mail, servi par l'app : `<APP_URL>/email-logo.png`. C'est le SVG du kit exporté en PNG, sur fond blanc, car les messageries n'affichent pas le SVG. Images bloquées : le nom du produit s'affiche à la place.
- Rendu clair uniquement : `color-scheme: light only`. Une messagerie peut l'ignorer.
- Textes dans `emails.layout` (français et anglais) ; ce qui entoure le contenu vient de `mail_chrome.ts`.
- Brief de marque : règles des e-mails (polices non chargées, logo, rendu clair).
- Tests : `mail_layout.spec.ts`, `mail_chrome.spec.ts`, `mail_frame.spec.ts` (chaque e-mail), `web/e2e/emails.spec.ts` à 600 et 360 px. L'essai dans Gmail, Apple Mail et Outlook reste à faire à la main (#381).
