# 2026-12-28 : l'en-tête de l'app disparaît sur ordinateur et tablette (#310, #58)

- La ligne d'en-tête (48 px sur ordinateur, jusqu'à trois lignes sur une tablette en portrait) n'existe plus. Le logo et le **menu de compte** sont en haut de la barre latérale ; dans une barre étroite (moins de 212 px), le symbole remplace le logo complet.
- Menu de compte (`AccountMenu.vue`) : adresse e-mail, langue, réglages, déconnexion. Le téléphone garde son en-tête (`PhoneHeader.vue`) et ouvre le même menu, qui y gagne donc le choix de la langue.
- Barre latérale repliée : le menu de compte et l'état de la synchronisation (une icône qui ouvre le détail) passent en haut de la liste de notes, ou de l'éditeur si la liste est repliée aussi (`FoldedSidebarControls.vue`). Le mode sans distraction les masque, comme avant.
- Réglages, aide et statistiques : leur première ligne (`AppPageHeader.vue`) porte aussi l'état de la synchronisation et le menu de compte, et reste visible pendant le défilement.
- Bibliothèque locale impossible à ouvrir : un en-tête garde le logo et le menu de compte, pour pouvoir se déconnecter.
- La fenêtre de note de l'app de bureau et la présentation ne changent pas.
- Composants de base : `BaseMenu` accepte des groupes nommés (`group`), `BasePopover` un alignement à gauche (`align`), `BrandLogo` une petite taille (`small`). `PhoneSyncButton.vue` devient `SyncStatusButton.vue` ; `useSyncPlacement` est supprimé.
- Tests : `web/e2e/account_menu.spec.ts`, et tests unitaires des composants.
