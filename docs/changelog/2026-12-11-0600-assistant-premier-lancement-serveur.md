# 2026-12-11

## Assistant de premier lancement : marque sur le compte, côté serveur (#82, #80)

- **Objet** : le compte retient que l'assistant de premier lancement (SPEC §8.9) a été terminé ou passé, pour qu'il ne s'ouvre plus de lui-même sur aucun appareil. Même modèle que l'étape « Personnalisez » (`themeStepSeen` / `users.theme_step_seen_at`).
- **Migration** `1796965200000_add_onboarding_completed_at_to_users_table` :
  - colonne `users.onboarding_completed_at` (`timestamptz`, nulle tant que l'assistant n'a été ni terminé ni passé) ;
  - les comptes existants sont marqués comme l'ayant terminé (`now()`) : ils ne voient jamais l'assistant s'ouvrir seul ;
  - `down()` retire la colonne.
- **Contrat partagé** (`@calepin/shared`) : `AuthUser` gagne `onboardingCompleted` (booléen) ; `UpdateAccountInput` gagne `onboardingCompleted?: true`.
- **`PATCH /api/account`** accepte `onboardingCompleted: true` :
  - la date est posée une seule fois et ne bouge plus si la marque est renvoyée (appel rejouable, par exemple après un passage hors ligne) ;
  - toute autre valeur (`false`, chaîne…) est refusée (422) et rien n'est enregistré : la marque ne peut pas être retirée ;
  - les autres champs du compte (fuseau, thème, étape du thème) ne changent pas.
- **Profil** (`GET /api/auth/me`, réponses d'inscription et de connexion) : `onboardingCompleted` vaut `false` pour un compte tout juste créé.
- **Fichiers** :
  - créé : `server/database/migrations/1796965200000_add_onboarding_completed_at_to_users_table.ts` ;
  - modifiés : `server/app/services/account_service.ts`, `server/app/validators/account.ts`, `server/app/transformers/auth_user_transformer.ts`, `server/database/schema.ts` (régénéré par la migration, seule la nouvelle colonne s'ajoute).
- **Factory** : `UserFactory` laisse la colonne nulle par défaut, comme `themeStepSeenAt` ; un test qui a besoin d'un compte ayant terminé l'assistant passe `merge({ onboardingCompletedAt })`.
- **Tests** :
  - route du compte : cas nominal, marque renvoyée, `false` et autre valeur refusés sans rien enregistrer, cloisonnement entre deux comptes, session requise ;
  - inscription : le nouveau compte n'a pas terminé l'assistant ;
  - `AccountService.update` : marque posée, première date conservée, marque intacte quand elle n'est pas fournie ;
  - `AuthUserTransformer` : forme exacte du profil, valeur pour un compte neuf et pour un compte marqué.
