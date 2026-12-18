# 2026-12-18

## Réglages : un onglet par thème (#235)

La page Réglages empilait 14 sections sur un long défilement ; elle est découpée en onglets, chacun à sa propre adresse.

- **Routes** : `/settings/:tab`, avec `account`, `appearance`, `notes`, `shortcuts`, `ai`, `advanced`, `about`. Le nom de route `settings` demande désormais le paramètre `tab` (helper `settingsRoute(tab, ancre?)`).
  - `/settings` seul ouvre l'onglet Compte ; une adresse d'avant les onglets (`/settings#templates`, `/settings#shortcuts`) ouvre l'onglet qui contient la section, ancre gardée ; un onglet inconnu ouvre Compte.
  - L'onglet Avancé n'existe que dans l'application de bureau : sur le web il n'est pas proposé et son adresse renvoie vers Compte (vérifié par le garde global du routeur, y compris quand seul l'onglet change).
- **Regroupement** :
  - Compte : compte, sécurité (double authentification), suppression du compte ;
  - Apparence ;
  - Notes : stockage et hors ligne (export compris), import, modèles ;
  - Raccourcis ;
  - IA et agents : assistant en ligne, jetons des agents (MCP) ;
  - Avancé (bureau) : serveur local, fichiers personnalisés, plugins ;
  - À propos : informations légales.
- **Navigation** : liens (et non liste d'onglets ARIA, puisque chaque onglet est une page), `aria-current="page"` sur l'onglet ouvert ; colonne à gauche sur écran large, rangée défilant horizontalement sur téléphone ; zones tactiles de 44 px.
- **Onglets gardés en mémoire** (`KeepAlive`) : ce qui a été tapé dans un onglet (nouvelle adresse e-mail, mots de passe, réglages de l'assistant) reste en place après un passage par un autre onglet, et la liste des jetons n'est pas rechargée à chaque retour. Chaque onglet est chargé à sa première ouverture (`defineAsyncComponent`) ; le PWA les précache tous pour le hors ligne.
- Une section appelée par son ancre (`#templates`, `#shortcuts`) défile jusqu'à elle à l'ouverture et au retour sur son onglet (composable `useAnchorScroll`, qui remplace le code recopié dans les deux sections).
- La commande « Réglages » (`mod+,`) ne change pas d'onglet quand les réglages sont déjà ouverts.
- - Les liens existants mènent au bon onglet : Modèles de la barre latérale et du sélecteur de modèles (`/settings/notes#templates`), commandes « Réglages » et « Raccourcis clavier » de la palette.
- **Fichiers créés** : `web/src/helpers/settings_tabs.ts`, `web/src/components/settings/SettingsTabNav.vue`, un composant par onglet dans `web/src/components/settings/tabs/`, `web/e2e/settings.ts` (ouvrir un onglet dans les tests) ; libellés `settings.tabs.*` en français et en anglais.

Vérifications :
- Vitest : helper des onglets, `useAnchorScroll` (montage, sans ancre, retour d'un onglet gardé en mémoire), saisie gardée d'un onglet à l'autre, commande « Réglages » déjà dans les réglages, routeur (redirections, onglet Avancé refusé sur le web), navigation des onglets, page (sections de chaque onglet, onglet courant, passage d'un onglet à l'autre), liens de la barre latérale, du sélecteur de modèles et de la palette.
- Playwright : `settings_tabs.spec.ts` (onglet par défaut, changement d'onglet, rechargement, bouton retour, ancienne ancre, pas d'onglet Avancé sur le web, saisie gardée après un passage par un autre onglet), axe sur chaque onglet atteint au clavier ; parcours existants mis à jour pour ouvrir le bon onglet.
