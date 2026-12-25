# 2026-12-25

## Le site mène un nouveau visiteur à l'inscription, dans sa langue

- Accueil du site : le bouton principal devient « Créer un compte gratuit » (`/register`) ; il menait au téléchargement Mac, et « Ouvrir la version web » arrivait sur la page de connexion. Le téléchargement Mac passe en second. « Ouvrir l'app » reste dans l'en-tête pour les utilisateurs déjà inscrits.
- Sur téléphone, le téléchargement Mac n'est plus proposé dans le haut de page ni dans le bandeau final (`notOnPhones`, `site/src/components/buttons.ts`) ; il reste dans la section « Télécharger ».
- Les liens des pages françaises vers l'app portent `?lang=fr` (`siteLinks(brand, locale)`, `site/src/links.ts`). Les pages anglaises n'ajoutent rien, pour ne pas défaire un choix fait dans l'app.
- L'app lit `lang` à l'ouverture (`localeFromAddress()`, `web/src/helpers/locale.ts`), garde la langue sur l'appareil comme un choix fait dans le menu, puis retire le paramètre de l'adresse. Une valeur inconnue est ignorée. Une fois connecté, la langue du compte l'emporte, comme avant.
- `localeQueryKey` dans `@calepin/shared` ; SPEC §2 précisée.
- Tests : `links.spec.ts`, `locale.spec.ts`, `i18n/index.spec.ts`, parcours Playwright dans `site.spec.ts` et `auth.spec.ts`.
