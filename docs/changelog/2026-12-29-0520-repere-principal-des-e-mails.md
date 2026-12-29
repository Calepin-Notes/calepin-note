# 2026-12-29 : repère principal dans les e-mails (#404)

- La carte des e-mails transactionnels (`server/app/helpers/mail_layout.ts`) porte `role="main"` : un lecteur d'écran peut aller droit au contenu quand la messagerie affiche l'e-mail comme un document. Le rendu ne change pas, et le texte d'aperçu masqué reste en dehors.
- Répare `web/e2e/emails.spec.ts` sur `main` : #388 a ajouté la règle axe `landmark-one-main` à `violations()`, que #393 applique au HTML d'un e-mail. Les règles de structure restent les mêmes pour tous les écrans.
- Test : `server/tests/unit/helpers/mail_layout.spec.ts`.
