# 2026-12-09

## Limite d'inscriptions réglable pour les tests de bout en bout

- Nouvelle variable d'environnement facultative `REGISTRATION_LIMIT_PER_HOUR` (`server/start/env.ts`) : nombre de comptes qu'une même adresse IP peut créer par heure. Valeur par défaut inchangée : 10.
- `server/start/limiter.ts` exporte `registrationLimitPerHour`, utilisé par le limiteur `registration` et par le test fonctionnel de limitation (`tests/functional/auth/register.spec.ts`).
- `server/.env.test` fixe la valeur de production (10), quel que soit le `.env` local.
- La CI relève la limite à 1000 pour la seule étape Playwright : la suite crée désormais plus de 10 comptes (un par fichier de spec, plus quelques parcours d'inscription).
- Documentée dans `server/.env.example` (commentée).
