# 2026-12-10

## Barre latérale : sections repliables, recherche, entrée Modèles, synchro en pied de barre (#93)

- **Sections repliables** : « Statut », « Tags » et « Agents IA » se replient depuis leur titre (bouton avec `aria-expanded`). L'état est gardé sur l'appareil (`layout.collapsedSections` dans localStorage). `SidebarSection` reçoit la prop `collapse-id` ; le store `layout` expose `isSectionCollapsed` et `toggleSection`. Les boutons d'action d'une section restent visibles quand elle est repliée.
- **Boutons de recherche** sur les titres « Carnets » et « Tags » : ils ouvrent la palette de commandes avec le préfixe `/` (carnets) ou `#` (tags).
- **Entrée « Modèles »** sous « Toutes les notes » (SPEC §8.1 et §8.6) : elle ouvre Réglages > Modèles. La section Modèles se place maintenant en vue quand la page est ouverte sur `#templates` (le lien du sélecteur de modèles en profite aussi).
- **Agents IA** : la zone est toujours affichée. Elle indique « Aucun agent connecté », « 1 agent connecté » ou « n agents connectés », et « Aucune activité pour l'instant. » tant qu'aucune note n'a été lue ou écrite par un agent.
- **État de synchronisation** : sur ordinateur, il est en bas de la barre latérale, en version compacte (textes coupés, détail en infobulle). Il reste dans l'en-tête sur téléphone, quand la barre latérale est repliée, en mode sans distraction et sur la page des réglages. Un seul indicateur est monté à la fois (nouveau composable `useSyncPlacement`), donc une seule zone d'annonce pour les lecteurs d'écran.
- **Tests** : specs Vitest des composants, du store et du composable ; parcours Playwright « sections repliées conservées après rechargement, recherche limitée à une source, entrée Modèles, indicateur dans la barre latérale ».
