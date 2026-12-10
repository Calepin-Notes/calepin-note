# 2026-12-10 : guide Notes d'Apple, corrections après relecture

Issue #90.

- **Détection du Mac** : `isMacComputer` écarte explicitement iPhone, iPad et iPod (leur agent utilisateur contient « like Mac OS X »). Le test utilise un vrai agent utilisateur d'iPhone.
- **Tests e2e** : le test « bouton absent hors Mac » impose la plateforme au navigateur ; il passait par hasard sous Linux et aurait échoué sur le Mac d'un développeur.
- **Guide** : l'étape 2 précise d'adapter le chemin si le script est enregistré ailleurs ou renommé par le navigateur (`export-apple-notes (1).js`).
- **Contrat script / import** : `web/src/import/apple_notes_contract.spec.ts` importe le fichier exact que les tests du script attendent en sortie (`scripts/fixtures/apple-note.html`). Un changement du format du script casse ce test.
