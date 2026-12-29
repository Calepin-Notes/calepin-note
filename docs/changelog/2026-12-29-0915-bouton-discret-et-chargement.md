# 2026-12-29 : bouton discret et chargement visible (#303)

- **`BaseButton variant="quiet"`** : texte seul, fond `hover` sous le curseur, pour une action à côté des principales. Il sert à « Passer la configuration » et « Passer la visite » (premier lancement), à « Désélectionner » (barre d'actions groupées) et à « Renvoyer » (bandeau e-mail du téléphone), ces deux derniers étant auparavant des boutons faits à la main.
- **Chargement visible** : avec `loading`, une icône qui tourne prend la place du libellé. Le bouton garde sa largeur et son nom pour les lecteurs d'écran, il n'est plus grisé. Si le système demande moins d'animations, l'icône pulse au lieu de tourner. Tous les boutons qui passaient déjà `loading` en profitent (connexion, exports, formulaires des réglages…).
- Catalogue `/design-system` et brief (§6) à jour.
- Tests : `BaseButton.spec.ts`, et `button_states.spec.ts` (Playwright : icône visible, taille inchangée, contraste dans les 12 thèmes).
