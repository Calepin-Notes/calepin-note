# Application de référence : analyse du design system et écarts

Document de travail pour Calepin Notes. Il décrit comment l'interface de l'application de référence est construite (fondations, jetons, composants, thèmes), ce que Calepin Notes en reprend, et les écarts constatés sur des captures d'écran. Analyse du 9 décembre 2026, écarts mis à jour le 10 décembre 2026, écart de positionnement ajouté le 21 décembre 2026.

`SPEC.md` fait foi, puis `docs/brand-brief.md`. Ce document ne crée aucune règle : il sert à décider.

## 1. Sources et limites

- Les feuilles de style publiées par l'éditeur sous licence MIT (jetons de design, variables de l'interface, styles de base des composants), sa documentation publique et des captures d'écran de l'application.
- Pas de mesure à l'écran : les largeurs de colonnes, les marges de chaque écran et les animations ne sont pas publiées et ne figurent pas ici.
- Les valeurs sont celles du thème par défaut à la date de l'analyse. Elles peuvent changer d'une version à l'autre.

## 2. Principes observés

- Outil de travail dense : taille de base de 14 px, police système, peu de décor.
- Palette neutre (gris) et une seule couleur d'accent, le bleu. La couleur signale un état, elle ne décore pas.
- Tout passe par des variables CSS sémantiques. Un thème ne redéfinit que les variables qu'il veut changer.
- Clair et sombre dans la même feuille, par la fonction CSS `light-dark()`.

## 3. Architecture technique

- Couches CSS ordonnées : remise à zéro, base, jetons, recettes, utilitaires, puis thème (interface, aperçu, syntaxe).
- Jetons en deux formes : couleur opaque (`--color-<famille>-<niveau>`) et triplet HSL sans la fonction, pour y ajouter une opacité.
- Niveaux de 50 à 950 et familles de couleurs de la palette Tailwind.
- Environ 900 variables d'interface, nommées `<composant>-<partie>-<état>-<propriété>`.
- Fichiers séparés pour les statuts, les tags, l'avancement des tâches, l'aperçu Markdown, la coloration syntaxique et les diagrammes.

## 4. Fondations

### Typographie

| Élément | Valeur |
|---|---|
| Police de l'interface | police système |
| Taille de base | 14 px |
| Interligne | 1,4285 (20 px pour 14 px) |
| Titres h1 à h5 | 2 em, 1,5 em, 1,25 em, 1 em, 0,875 em |
| Graisse des titres et des boutons | 600 |
| Graisse des étiquettes | 500 |
| Police de l'éditeur | réglée par l'utilisateur ; les thèmes ne l'imposent pas |

### Couleurs sémantiques

| Rôle | Mode clair | Mode sombre |
|---|---|---|
| Couleur principale | blue-500 | blue-400 |
| Fond de page | blanc | neutral-950 |
| Texte | noir à 87 % | neutral-50 à 87 % |
| Texte atténué | noir à 60 % | neutral-50 à 60 % |
| Texte non sélectionné | noir à 40 % | neutral-50 à 40 % |
| Bordure | neutral-900 à 15 % | neutral-100 à 10 % |
| Sélection de texte | blue-200 | sky-600 |
| Positif, négatif, info, alerte | green-500, red-500, sky-500, amber-400 | green-500, red-500, cyan-400, amber-400 |

- Le texte n'est jamais un gris fixe : c'est du noir ou du blanc avec une opacité.
- Chaque type de message a trois variables : couleur, fond à 10 %, texte foncé à 90 %.

### Formes, ombres et mouvement

| Jeton | Valeur |
|---|---|
| Rayon par défaut (boutons, champs, menus) | 7 px |
| Grand rayon | 12 px |
| Ombre flottante (menus, infobulles) | 0 2px 4px à 12 % + 0 2px 10px |
| Contour de focus | 2 px, bleu ciel à 40 % |
| Transitions | 0,1 s, ease |
| Barre de défilement | 6 px, poignée noire à 20 % |
| Élément désactivé | opacité 0,45 |

## 5. Composants observés

- **Mise en page** : trois zones (barre latérale, liste de notes, éditeur) ; mode sans distraction qui masque les deux premières.
- **Barre latérale** : toutes les notes, modèles, carnets (icône, glisser-déposer), statuts, tags, activité des agents, état de synchronisation en bas. Boutons de recherche et d'ajout sur les titres de section ; sections repliables.
- **Liste de notes** : champ de recherche, bouton de tri portant l'ordre courant, bouton de création en icône seule. Chaque ligne montre le chemin du carnet, le titre, une date relative, l'avancement des tâches, les tags et un extrait. Les notes épinglées sont en tête, sans section à part.
- **Éditeur** : en-tête (précédent, suivant, modes d'affichage, plan, sans distraction, menu d'actions), titre à fond transparent, barre flottante à la sélection de texte.
- **Aperçu Markdown** : styles proches de ceux de GitHub, alertes à cinq niveaux, blocs de code avec en-tête et bouton copier, diagrammes stylés par variables.
- **Statuts, tags, avancement** : quatre statuts, quatorze couleurs de tag, barre d'avancement des tâches.
- **Boutons et champs** : cinq variantes de bouton, quatre états stylés par variante, cases à cocher et interrupteurs.
- **Menus et fenêtres** : menus et popups à 7 px de rayon et ombre flottante, infobulles personnalisées.
- **Palette de recherche** : ouverture par Ctrl/Cmd+K, recherche floue, préfixes par source.
- **Premier lancement** : assistant en fenêtre modale (choix du thème, structure de départ, connexion d'un agent, exemple de travail avec un agent), puis visite guidée par bulles ancrées.

## 6. Ce que Calepin Notes en reprend

La méthode et la structure, pas l'apparence (SPEC §8).

| Sujet | Application de référence | Calepin Notes aujourd'hui |
|---|---|---|
| Source des jetons | feuilles CSS par composant | `shared/src/brand.ts`, converti en `@theme` Tailwind |
| Nommage | par composant et par état | par rôle de palette (`page`, `surface-muted`, `selected`…) |
| Mode sombre | `light-dark()` | mêmes jetons redéfinis sous `data-theme` |
| Fond de page | blanc | `page` |
| Barre latérale | gris clair | `surface-muted` |
| Liste de notes | blanc cassé | `page` |
| Éditeur | blanc | `white` |
| Texte et texte atténué | noir à 87 % et à 60 % | `ink` et `ink-soft` |
| Bordures | gris à 15 %, 1 px | `outline`, 1 px |
| Couleur principale | bleu | `accent` (`accent-strong` sous du texte clair) |
| Ligne sélectionnée | fond bleu plein | fond `selected`, texte `ink` |
| Rayons | 7 px et 12 px | 7 px (contrôles) et 12 px (cartes, fenêtres) |
| Densité | 14 px sur 20 px | 14 px sur 20 px |
| Polices | police système | Inter, titres en Nunito, code en JetBrains Mono |
| Statuts | gris, ambre, vert, rose | pastels `mint`, `sun`, `lavender`, `rose`, avec icône |
| Thème neutre | par défaut | Graphite, optionnel |

L'analyse du 9 décembre annonçait des bordures de 2 px, des rayons de 16 à 24 px et une sélection par bordure corail. Ces valeurs sont périmées depuis la passe de densité (#61).

## 7. Écarts constatés sur les captures (10 décembre 2026)

### Déjà en place

- Trois colonnes redimensionnables, mode sans distraction, palette de commandes.
- Carnets imbriqués avec icône et compteur, statuts et tags avec compteur, corbeille, notes épinglées.
- Activité des agents, note qui clignote, marque « non lu ».
- Sélecteur de modèles avec recherche et aperçu.
- Jetons d'accès MCP et commande de connexion pour Claude Code.
- Contexte de projet pour les agents : un carnet par projet, règle à coller dans `CLAUDE.md` / `AGENTS.md`, modèles « Agents IA » de la galerie, guide sur la page Aide (#257).

### À faire

| Écart | Issue |
|---|---|
| Liste de notes : bouton de tri portant l'ordre courant, dates relatives, création en icône seule | #92 |
| Barre latérale : sections repliables, boutons de recherche, entrée Modèles, zone agents toujours visible, synchro en bas | #93 |
| « Nouvelle note » ouvre le sélecteur de modèles | #94 |
| Commandes de connexion pour Codex et configuration JSON | #83 |
| Carnets et modèles de départ | #34 |
| Assistant de premier lancement, étape de connexion d'un agent | #82 |
| Visite guidée | #80 |
| Sélecteur visuel de thèmes, autres thèmes | #79 |
| Exemple « planifier avec son agent » | #84 |
| Interrupteur du serveur MCP | #85 |
| Contexte partagé entre agents et projets : section sur le site marketing (#252) ; la convention, la règle à coller, les modèles et le guide sont faits | #257 |

### Proposé pour la SPEC, non décidé

- Sens du tri (croissant ou décroissant) dans la liste de notes.
- Avancement des tâches (« 0 sur 3 ») sur les lignes de la liste.
- Catégories de modèles dans le sélecteur.
- Création d'un tag depuis la barre latérale.

### Écarts assumés

- Identité visuelle : couleurs chaudes, pastels, Nunito. Le thème neutre reste optionnel.
- Sombre : surfaces cacao, jamais de noir pur.
- Ligne sélectionnée : fond `selected` doux, pas d'aplat de la couleur principale.
- Nommage des jetons par rôle de palette, pas par composant. À revoir si les plugins (phase 15) demandent des variables par composant.
- Les écarts fonctionnels de SPEC §8.11.
- Pas de chiffrement de bout en bout de la synchronisation, que l'application de référence met en avant : la recherche et le serveur MCP tournent côté serveur.

## 8. Cadre légal

- Les feuilles de style analysées sont sous licence MIT : leur code peut être réutilisé en conservant la mention de copyright et le texte de la licence. Calepin Notes n'en reprend aucun fichier.
- L'application elle-même n'est pas open source : son apparence, ses textes, son nom et son logo ne sont pas couverts par cette licence.
- Ceci n'est pas un avis juridique. Pour un produit concurrent payant, faire valider le degré de ressemblance.
