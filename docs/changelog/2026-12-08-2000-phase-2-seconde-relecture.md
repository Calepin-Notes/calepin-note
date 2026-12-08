# 2026-12-08 — Phase 2 : corrections de la seconde relecture

Seconde relecture de la PR de phase 2 (couche de données et interface), corrigée.

## Données locales

- Le compte garde toujours un carnet par défaut : désigner comme défaut un carnet supprimé entre-temps (autre onglet) ne change rien.
- Restauration : les notes qui ne sont plus dans la corbeille sont ignorées ; si le carnet de repli a disparu, le carnet par défaut enregistré est utilisé.
- Un carnet n'est jamais créé ni déplacé sous un carnet supprimé entre-temps (il est créé au premier niveau) ; un tag n'est jamais lié à une note supprimée.
- Comparaison des noms de tags indépendante de la langue du navigateur (comme `lower()` côté serveur).
- Liens note-tag lus par index (`linksBy`) au lieu de parcourir toute la table.
- Ordre des carnets : quand l'écart entre deux voisins devient trop petit, les frères sont renumérotés.
- Chemins des carnets (« Travail / Projets ») calculés en une seule passe.
- Brouillon : des modifications ne sont jamais enregistrées sur une autre note que la leur.
- Base locale : un échec à l'ouverture peut être réessayé ; une base supprimée ou mise à jour par un autre onglet est signalée (`library.failed`).
- Dupliquer une note enregistre d'abord le brouillon et nomme la copie d'après le titre enregistré ; une note dans la corbeille n'est pas dupliquée.

## Déconnexion

- La déconnexion se fait toujours localement. Serveur injoignable (hors ligne, erreur 5xx) : la fermeture de la session est retentée plus tard ; toute autre réponse (401, jeton CSRF périmé) vaut session fermée.
- Déconnexion en attente : un seul écouteur `online` pour la page, un seul envoi à la fois, verrou partagé entre onglets (Web Locks) avec la connexion ; jamais envoyée si quelqu'un s'est connecté depuis.
- Erreur de déconnexion affichée dans la fenêtre de confirmation.

## Interface

- Écran d'erreur avec « Réessayer » quand la base locale ne s'ouvre pas ou cesse de fonctionner (`LibraryLoadError`, clés `app.library.*`).
- Accessibilité : contour de focus visible sur le titre, placeholder contrasté, zones tactiles de 44 px (dépliage des carnets, ouverture d'une note, chemin), icône « épinglée » annoncée, note active signalée autrement que par la couleur, compteurs annoncés « 3 notes », carnet par défaut marqué d'une icône.
- Suggestions de tags fermées à la perte du focus ; Ctrl/Cmd+D ignoré quand une fenêtre de dialogue est ouverte.
- Redimensionnement des colonnes : `pointercancel` géré, touches Début / Fin, pas d'émission répétée de la même largeur.

## Tests

- Vitest : nouveaux tests pour chaque correctif, dont `HomePage.spec.ts`, `LibraryLoadError.spec.ts`, `library_failures.spec.ts`, `helpers/logout.spec.ts`, `helpers/session_lock.spec.ts`.
- Playwright : glisser des notes sur un carnet, restauration et suppression définitive groupées, retrait d'un tag par sa pastille, vérifications après rechargement complétées.

Suivi hors de cette PR : #8 (ne plus relire le contenu de toutes les notes à chaque enregistrement).
