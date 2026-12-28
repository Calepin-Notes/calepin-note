# 2026-12-28 : après un code refusé, le focus revient dans le champ

- Quand un code à deux facteurs est refusé ou incomplet, le champ reprend le focus et son contenu est sélectionné : le code suivant le remplace (#333).
- Concerne la connexion (code de l'application ou code de secours), l'activation, les nouveaux codes de secours, la désactivation et la suppression du compte.
- Dans les fenêtres qui demandent aussi le mot de passe, un mot de passe refusé ramène le focus dans son champ.

## Fichier créé

- `web/src/test/focus.ts` : vérification partagée par les tests des composants.
