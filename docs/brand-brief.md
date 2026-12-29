# Calepin Notes : brief d'identité visuelle

Document de référence à donner à une IA (ou à un designer) pour produire tout élément visuel du projet : interface, site, e-mails, visuels. Version du 8 décembre 2026.

(Aperçu du logo : voir le fichier apercu-kit.png ou le dossier calepin-notes-logo-kit.)

## 1. Le projet en bref

- Calepin Notes est une application de prise de notes en Markdown, inspirée d'une application de référence, utilisable hors ligne sur ordinateur et téléphone, avec un accès pour les agents IA (serveur MCP).
- Public visé : développeurs et utilisateurs à l'aise avec le Markdown, marché international (interface en français et en anglais).
- « Calepin Notes » est un nom de travail : il n'est pas encore validé juridiquement. Le nom doit rester facile à remplacer partout.
- Code hébergé dans l'organisation GitHub calepin-notes, dépôt calepin-notes.

## 2. Personnalité

Trois mots : doux, clair, accueillant. L'outil est sérieux, mais son apparence est chaleureuse et un peu joueuse. On doit avoir envie d'y écrire.

### À faire

- Fond crème très clair, beaucoup d'air.
- Formes très arrondies, contours épais jaune pâle.
- Pastels pour distinguer et classer (carnets, tags).
- Une seule couleur d'action : le corail.
- Typographie ronde et grasse pour les titres.

### À éviter (directions déjà testées et refusées)

- Les aplats sombres et les palettes bleu-vert foncé : jugés trop sombres. La règle vaut entièrement pour Calepin, l'identité de la marque ; seuls les thèmes optionnels peuvent avoir des fonds bleu-vert foncé (Nord et Solarized en sombre, voir section 4).
- Les formes rectilignes et les angles droits.
- Les symboles trop littéraux : carnet avec élastique, page cornée, dièse Markdown.
- Les polices à empattements (serif) pour la marque.
- Les dégradés, les ombres portées marquées, les emojis à la place d'icônes.

## 3. Logo

Symbole « feuillets lignés » : trois carrés arrondis déployés en éventail. Les deux du fond sont pastel (lavande à gauche, menthe à droite). Celui du dessus est corail et porte deux lignes crème, la seconde plus courte. Dans le logo, le nom s'écrit toujours en minuscules : « calepin » en Nunito 900, suivi de « notes » en Nunito 600, de la même couleur.

### Fichiers fournis (dossier calepin-notes-logo-kit)

| Fichier                                       | Usage                                                        |
| --------------------------------------------- | ------------------------------------------------------------ |
| svg/calepin-notes-logo.svg                    | Symbole + nom, sur fond clair                                |
| svg/calepin-notes-logo-inverse.svg            | Symbole + nom, sur fond corail profond                       |
| svg/calepin-notes-symbole.svg et -inverse.svg | Symbole seul                                                 |
| svg/calepin-notes-icone.svg et -corail.svg    | Icône d'application (tuile beurre ou corail)                 |
| png/                                          | Les mêmes en PNG haute définition                            |
| web/                                          | Favicons, icône Apple, icônes PWA 192 et 512, icône maskable |

### Règles d'usage

- Utiliser les fichiers du kit tels quels. Ne jamais redessiner, déformer, recolorer ni faire pivoter le logo.
- Version standard sur fond crème, blanc ou beurre. Version inversée sur fond corail profond uniquement.
- Exception, dans les thèmes optionnels seulement (section 4) : le logo actuel se pose sur les fonds du thème, fichiers du kit inchangés, version standard en clair et version inversée en sombre. Il n'est jamais recoloré aux couleurs du thème. Aucune exception pour Calepin.
- En Calepin sombre, le logo se pose sur une tuile beurre (#FCF1CC, la valeur de référence de `surface-muted` : `logoTileColor` dans `shared/src/brand.ts`), en version standard (décision du 29 décembre 2026). La valeur est fixe : le `surface-muted` du mode sombre est un brun. Coins arrondis du rayon `control`.
  - La tuile contient la zone de protection : un tiers de la hauteur du symbole, libre sur les quatre côtés.
  - Logo complet à 140 px de large au moins dans la tuile, sinon le symbole seul (barre latérale étroite, téléphone).
  - Pas de tuile en Calepin clair ni dans les thèmes optionnels.
- Zone de protection : laisser autour du logo un espace libre égal à la hauteur d'une ligne crème du symbole multipliée par quatre, soit environ un tiers de la hauteur du symbole.
- Taille minimale du logo complet : 140 px de large. En dessous, utiliser le symbole seul.
- À 16 px, les deux lignes ne se distinguent plus : c'est accepté, la silhouette (corail sur deux pastels) suffit.
- Ne pas placer le logo sur une photo ou sur un pastel autre que le beurre.

### Code SVG du symbole, version standard

```
<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 11 60 46">
  <rect x="17" y="19" width="30" height="30" rx="8" fill="#C9BEF2" transform="rotate(-30 32 54)"/>
  <rect x="17" y="19" width="30" height="30" rx="8" fill="#8FD9BC" transform="rotate(30 32 54)"/>
  <rect x="17" y="14" width="30" height="30" rx="8" fill="#E8573A"/>
  <rect x="23" y="23" width="18" height="4.4" rx="2.2" fill="#FFFBF2"/>
  <rect x="23" y="31" width="11" height="4.4" rx="2.2" fill="#FFFBF2"/>
</svg>
```

### Code SVG du symbole, version inversée (sur fond corail profond)

```
<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 11 60 46">
  <rect x="17" y="19" width="30" height="30" rx="8" fill="#F6C445" transform="rotate(-30 32 54)"/>
  <rect x="17" y="19" width="30" height="30" rx="8" fill="#F6CAD6" transform="rotate(30 32 54)"/>
  <rect x="17" y="14" width="30" height="30" rx="8" fill="#FFFBF2"/>
  <rect x="23" y="23" width="18" height="4.4" rx="2.2" fill="#E8573A"/>
  <rect x="23" y="31" width="11" height="4.4" rx="2.2" fill="#E8573A"/>
</svg>
```

## 4. Couleurs

| Jeton         | Hex     | Rôle                                        |
| ------------- | ------- | ------------------------------------------- |
| accent        | #E8573A | Action principale, sélection, accent        |
| accent-strong | #C4442B | Fond portant du texte clair, texte d'accent |
| sun           | #F6C445 | Accent secondaire, pastel de classement     |
| mint          | #8FD9BC | Pastel de classement                        |
| lavender      | #C9BEF2 | Pastel de classement                        |
| rose          | #F6CAD6 | Pastel de classement                        |
| surface-muted | #FCF1CC | Fonds doux, barre latérale, tuile d'icône   |
| line          | #F5DF9B | Bordures de 1 px                            |
| page          | #FFFBF2 | Fond principal                              |
| ink           | #2A1F14 | Texte                                       |
| ink-soft      | #6A5A3E | Texte secondaire                            |

### Contrastes mesurés (WCAG)

| Association                             | Rapport | Verdict                                     |
| --------------------------------------- | ------- | ------------------------------------------- |
| Texte ink sur page                      | 15,6:1  | Tout texte                                  |
| Texte ink-soft sur page                 | 6,5:1   | Tout texte                                  |
| Texte ink sur surface-muted             | 14,3:1  | Tout texte                                  |
| Texte page sur accent-strong            | 4,8:1   | Tout texte                                  |
| Texte accent-strong sur page            | 4,8:1   | Tout texte                                  |
| Texte page sur accent                   | 3,5:1   | Grand texte gras uniquement (24 px et plus) |
| Texte accent sur page                   | 3,5:1   | Grand texte gras uniquement                 |
| Texte ink sur mint, lavender, rose, sun | > 9:1   | Tout texte                                  |

- Règle : 4,5:1 au minimum pour le texte courant, 3:1 pour le grand texte et les éléments graphiques.
- Texte d'accent : `accent-strong` seulement sur page et surface. Sur les autres surfaces (surface-muted, surlignage, alerte, en-tête de tableau, code en ligne), le lien ou le mot mis en avant est en `ink`, souligné ou en gras.
- Les pastels et le jaune ne portent jamais de texte clair. Ils portent du texte ink ou rien.
- Les quatre pastels de classement d'un thème se distinguent à l'œil : distance perceptuelle OKLab de 0,085 au moins entre deux d'entre eux (la paire la plus proche de Calepin, lavender et rose, est à 0,087), et chacun reste dans la famille de son nom, que les agents choisissent pour un tag (menthe verte, lavande violette, rose, soleil jaune ou ambre). Testé pour les 12 thèmes dans `brand.spec.ts`.
- Une information ne repose jamais sur la couleur seule : ajouter un libellé ou une icône (par exemple pour les statuts de note).
- Proportions indicatives d'un écran : environ 70 % crème et blanc, 15 % beurre, 10 % pastels, 5 % corail.
- Mode sombre (validé en phase 8) : dérivé des mêmes jetons, redéfinis sous `[data-theme='dark']` (`darkColors` dans `shared/src/brand.ts`). Fonds cacao chauds, jamais de noir pur ; les pastels deviennent des teintes profondes qui portent du texte crème clair ; `accent-strong` devient un corail clair pour le texte d'accent. Les mêmes seuils de contraste s'appliquent, vérifiés par les tests de `brand.spec.ts`. Le mode clair reste l'identité de référence (manifeste, exports).
- Thème optionnel Graphite (clair et sombre) : les mêmes jetons portent des valeurs de la palette Tailwind CSS (licence MIT) : gris neutres, accent bleu (`graphiteLightColors` et `graphiteDarkColors` dans `shared/src/brand.ts`). Il n'est jamais le thème par défaut.
- Thèmes optionnels Nord, Solarized, Catppuccin et Gruvbox (chacun en clair et en sombre) : palettes ouvertes, utilisées sous leur nom et leur licence. Aucun n'est le thème par défaut.
- Place des thèmes optionnels (décision du 28 décembre 2026) :
  - les 12 thèmes (six familles, en clair et en sombre) sont gardés ;
  - tous sont tenus au même niveau que Calepin, WCAG AA : 4,5:1 pour le texte, 3:1 pour les éléments d'interface. Une palette qui échoue est corrigée, jamais tolérée ni signalée comme moins lisible ;
  - ils peuvent s'écarter de l'identité sur deux points seulement : les fonds sombres bleu-vert (section 2) et le logo posé sur leurs fonds (section 3) ;
  - la marque elle-même (site par défaut, e-mails, exports, manifeste, visuels) reste en Calepin.

| Thème      | Palette                   | Auteur              | Licence | Source                                      |
| ---------- | ------------------------- | ------------------- | ------- | ------------------------------------------- |
| Graphite   | Tailwind CSS              | Tailwind Labs, Inc. | MIT     | https://github.com/tailwindlabs/tailwindcss |
| Nord       | Nord                      | Sven Greb           | MIT     | https://github.com/nordtheme/nord           |
| Solarized  | Solarized                 | Ethan Schoonover    | MIT     | https://github.com/altercation/solarized    |
| Catppuccin | Catppuccin (Latte, Mocha) | Catppuccin          | MIT     | https://github.com/catppuccin/palette       |
| Gruvbox    | Gruvbox                   | Pavel Pertsev       | MIT     | https://github.com/morhetz/gruvbox          |

- Règles communes aux palettes ouvertes (`themeCredits` et les palettes dans `shared/src/brand.ts`) :
  - chaque jeton prend la couleur de la palette qui tient son rôle (fond de page, barre latérale, texte, accent) ;
  - quand cette couleur n'atteint pas le seuil de contraste, elle est rapprochée du noir ou du blanc, juste assez, et la valeur est marquée « adjusted » ;
  - aucune palette n'a de pastels portant du texte : les quatre teintes de classement mélangent un accent de la palette avec le fond de page (« mixed ») ; quand deux d'entre elles se confondent, ou qu'une teinte sort de la famille de son nom, elles sont écartées en teinte et en saturation, à clarté presque égale (« spread ») ;
  - Solarized : le texte courant est base02 (base2 en sombre), car le texte prévu par la palette (base00, base0) reste sous 4,5:1 ;
  - Catppuccin Latte : le texte courant est un « text » assombri, et « text » sert de texte secondaire, pour que les teintes de syntaxe de l'éditeur (pastel mélangé au texte) gardent 4,5:1.
- Anneau de focus : `accent-strong` opaque, 2 px (3 px sur le site) ; 3:1 au moins sur page, panel, surface, surface-muted et `selected` dans chaque thème. Jamais `accent` ni une couleur translucide. Sur un fond `accent-strong` (bandeau du site), il prend la couleur `page`.
- Coloration du code (`codePalettes` dans `shared/src/brand.ts`) : chaque thème a ses couleurs, prises dans sa propre palette, sous la même licence (tableau ci-dessus). Sept rôles : mot-clé, chaîne, constante, fonction, type, propriété, commentaire (en italique) ; le reste est en `ink`, les lignes retirées et ajoutées en `danger` et `success`.
  - 4,5:1 au moins pour chaque couleur sur le fond du bloc, `surface` partout dans l'application, testé dans les 12 thèmes. Une couleur trop pâle est marquée « adjusted », comme les autres.
  - En Calepin : corail pour les mots-clés, puis les teintes de mint, lavender, sun et rose, assez foncées pour du texte.
  - La page publique d'une note partagée suit le thème qu'elle affiche : le mode sombre du visiteur donne des blocs sombres, fond compris.
  - Les exports gardent les couleurs claires de Calepin, quel que soit le thème, comme les blocs de code de la page publique à l'impression ; les e-mails n'ont pas de code coloré.
- Statuts : trois rôles que chaque thème définit, pris dans sa propre palette et jamais égaux à l'accent. À 4,5:1 au moins sur page, panel, surface et surface-muted, et toujours avec un libellé ou une icône.
  - `danger` : champ invalide, échec, action destructive et bouton qui la confirme. C'est le rouge de la palette ; en Calepin, une framboise prise dans la teinte de rose (#B3204A en clair, #FF8FA3 en sombre), pour ne pas se confondre avec le corail de l'action.
  - `success` : fait, ajouté. En Calepin, la teinte de mint (#1F7A5C en clair, #8FD9BC en sombre).
  - `warning` : demande une attention, rien n'est perdu (conflit, envoi refusé, stockage non garanti). En Calepin, la teinte de sun (#8A5A00 en clair, #F6C445 en sombre).
  - Teintes `danger-tint`, `success-tint`, `warning-tint` : la couleur à 16 % sur la surface, pour le fond d'une alerte, d'un badge ou d'une ligne de comparaison. Elles ne portent que du texte `ink` ; la couleur du statut va dans l'icône et la bordure.
  - Les pastels ne disent jamais un statut : ils ne servent qu'à classer (carnets, tags, statut d'une note).
- Alertes Markdown : une couleur par type, la même teinte dans tous les thèmes (`alertTokens`). Note en `info` (bleu), Astuce en `success`, Important en `important` (violet), Avertissement en `warning`, Attention en `danger`. Barre latérale dans la couleur pleine (3:1 au moins sur page et surface), fond à 16 %, texte `ink`, et toujours le nom du type en titre.
  - `info` et `important` ne servent qu'à ces alertes. En Calepin, `info` est le seul bleu de l'identité (#2F6DA8 en clair, #8EC1F0 en sombre) : aucun autre élément ne le prend. `important` suit la teinte de lavender (#6B4FC0 en clair, #C9BEF2 en sombre).
- Surfaces : même ordre dans tous les thèmes, avec un écart d'au moins 1,05:1 entre les trois colonnes (testé dans `brand.spec.ts`).
  - En clair, du plus foncé au plus clair : `surface-muted` (barre latérale), `panel` (liste de notes), `surface` (éditeur, cartes, champs, menus). En sombre : `panel`, `surface`, `surface-muted`.
  - `surface` est le plan surélevé : toujours plus clair que la page (`page`).
  - `panel` est égal à `page`, sauf en Calepin clair (#FEF7E4), où `page` est trop proche du blanc (1,03:1).
- Couleurs posées sur n'importe quelle surface, calculées à partir des jetons (`overlayColors()`) :
  - `control` : bordure des champs et des contrôles, `ink-soft` à 75 %, 3:1 au moins partout. `line` reste aux filets, aux cartes et aux menus ;
  - `hover` : ligne ou bouton sous le curseur, `ink` à 5 %, au moins 1,07:1 avec la surface ;
  - `veil` : voile derrière une fenêtre, `scrim` à 40 % en clair et à 70 % en sombre, où la page ne peut presque plus foncer : ce sont ses textes qui s'effacent.
- Jeton `selected` : fond de la ligne sélectionnée dans la barre latérale et la liste de notes, et du texte sélectionné dans l'éditeur (la couleur de `line` en Calepin clair, entre slate-200 et slate-300 en Graphite clair), à 1,15:1 au moins de la barre latérale et de la liste, et distinct du survol. Seuls `ink` et `ink-soft` y portent du texte (4,5:1). Les dates et les repères d'état de la liste (note épinglée, carnet par défaut) sont en `ink-soft` partout : l'accent reste réservé aux actions et à la sélection.

## 5. Typographie

| Police         | Graisses      | Usage                                   |
| -------------- | ------------- | --------------------------------------- |
| Nunito         | 800, 900      | Nom du produit, titres, chiffres clés   |
| Inter          | 400, 500, 600 | Interface, texte des notes, paragraphes |
| JetBrains Mono | 400, 500      | Code, étiquettes, métadonnées, statuts  |

- Les trois polices sont libres (licence OFL, Google Fonts). Dans l'application, elles sont hébergées localement, jamais chargées depuis un CDN.
- Titres : toujours en Nunito 800, quatre niveaux dans l'application, un jeton chacun (`web/src/styles/main.css`) :
  - `text-title-page`, 32 px (jusqu'à 46 px sur le site) : pages hors de l'application (compte, note partagée, pages légales) ;
  - `text-title-screen`, 18 px : écran de l'application (réglages, aide, activité) ;
  - `text-title-section`, 16 px : section, fenêtre, liste ;
  - `text-title-group`, 14 px : groupe à l'intérieur d'une section.
- Texte d'interface de 14 px en Inter sur des lignes de 20 px, sous un seul nom, `text-sm` (interligne 1,5 dans l'aperçu des notes) ; texte secondaire de 12 px (`text-xs`) ; étiquettes 11 à 13 px en JetBrains Mono, en capitales avec interlettrage de 0,08 em.
- Titres en bas de casse avec majuscule initiale, jamais tout en capitales (réservé aux petites étiquettes mono).

## 6. Formes et composants

- Densité : rayon de 7 px pour les contrôles (boutons, champs, menus), 12 px pour les grands blocs (cartes, fenêtres), bordures de 1 px.
- Cartes : fond blanc, bordure de 1 px en line, rayon de 12 px. Pas d'ombre ; menus et infobulles flottants avec une ombre légère.
- Mise en page : trois colonnes accolées (barre latérale, liste, éditeur) séparées par un filet de 1 px. Au milieu du filet, une prise de 4 × 32 px en `ink-soft` montre qu'il se déplace ; au survol, au glissement et au focus, prise et filet (3 px) passent en `accent-strong`.
- Ligne sélectionnée (barre latérale, liste de notes) : fond `selected`.
- Carte ou option choisie (thème, structure, icône, filtre, version de l'historique) : bordure `ink`, avec le fond `selected` ou une case cochée. Jamais le corail, trop proche d'un champ invalide. La coche reste. Composants : `BaseChoiceCard` (carte à cocher, titre et description) et `BaseChoiceTile` (image ou icône à choisir dans un groupe).
- Boutons : rayon de 7 px, 28 px de haut. Principal : fond accent-strong, texte page. Danger (`variant="danger"`) : fond `danger`, texte page (4,5:1 au moins dans les 12 thèmes), pour confirmer une suppression et rien d'autre. Secondaire : fond blanc, bordure `control`, texte ink. Discret (`variant="quiet"`) : texte ink seul, fond `hover` sous le curseur, pour une action à côté des principales (passer, désélectionner). En cours : une icône qui tourne prend la place du libellé, sans changer la largeur du bouton. Curseur en main sur tout bouton actif.
- Champs, listes déroulantes, groupes de choix : fond blanc, bordure `control` de 1 px (3:1 dans tous les thèmes).
- Texte indicatif des champs : `ink-soft`, jamais le texte à 50 %.
- Tuiles pastel : petite pastille, rayon de 6 px, fond pastel, placé à gauche du titre d'une note ou d'un carnet.
- Messages courts (notices) : une seule file, en bas au centre de chaque écran, au-dessus du bouton « Nouvelle note » sur téléphone. Fond ink, texte page, rayon de 7 px, ombre légère. Un message part tout seul ; une erreur porte une icône et reste jusqu'à ce qu'on la ferme.
- Badges (`BaseBadge`) : pilule, texte mono de 11 px en ink, toujours des mots, avec une icône quand elle aide. Fond surface-muted ; `surface` sur une zone déjà teintée ; `success-tint` (ajouté, accordé) et `warning-tint` (conflit, à vérifier) ; pastel pour les tags et les statuts de note.
- Champ de recherche (`BaseSearchField`) : un champ comme les autres avec la loupe à gauche ; ce qui agit sur la recherche (effacer, précédent, suivant) est dans le champ, à droite.
- Icônes : au trait, extrémités arrondies, épaisseur de 2 px, couleur ink. Jamais d'emoji.
- Barre latérale : fond surface-muted, lignes de 28 px, élément actif sur fond `selected`.
- Blocs de code : fond surface (surface-muted dans les exports), en-tête surface-muted, rayon de 7 px, JetBrains Mono.
- Infobulle (`BaseTooltip`) : nom d'un bouton à icône, avec son raccourci en touches, au survol (après 0,4 s) et dès le focus clavier, jamais au doigt. Fond `surface`, bordure `line`, texte ink de 12 px, rayon de 7 px, à 6 px du bouton. Elle ne porte rien d'autre que ce que le bouton annonce déjà.
- Zones tactiles : 44 px au minimum sur écran tactile ; 28 px à la souris.
- Espacements : multiples de 4 px ; 8 à 12 px entre éléments proches.

### E-mails

- Rendu clair uniquement (`color-scheme: light only`), couleurs de Calepin clair.
- Polices nommées mais jamais chargées : la messagerie affiche sa police système, c'est prévu.
- Logo : `web/public/email-logo.png`, le fichier `calepin-notes-logo.svg` du kit exporté en PNG sur fond blanc (les messageries n'affichent pas le SVG), à 190 px de large. Le nom du produit le remplace quand les images sont bloquées.
- L'adresse du lien est toujours écrite sous le bouton.

## 7. Jetons prêts à copier (CSS)

```
:root {
  --accent: #E8573A; /* action principale, sélection */
  --accent-strong: #C4442B; /* fond portant du texte clair, texte d'accent */
  --sun: #F6C445;          /* accent secondaire */
  --mint: #8FD9BC;         /* pastel de classement */
  --lavender: #C9BEF2;     /* pastel de classement */
  --rose: #F6CAD6;         /* pastel de classement */
  --surface-muted: #FCF1CC; /* fonds doux, barre latérale */
  --line: #F5DF9B; /* bordures de 1 px */
  --page: #FFFBF2; /* fond principal */
  --ink: #2A1F14; /* texte */
  --ink-soft: #6A5A3E; /* texte secondaire */
  --font-display: "Nunito", system-ui, sans-serif;
  --font-body: "Inter", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
  --radius-card: 12px; --radius-control: 7px; --radius-pill: 999px;
  --border: 1px solid var(--line);
}
```

## 8. Consignes à l'IA qui utilise ce document

- Respecte strictement les couleurs, polices et rayons ci-dessus. N'ajoute aucune couleur hors palette.
- N'emploie le corail que pour l'action et la sélection, jamais comme fond de grande surface, sauf le bandeau du logo inversé en accent-strong.
- Vérifie le contraste de chaque texte avec le tableau de la section 4.
- Utilise les fichiers du kit pour le logo. Si tu n'y as pas accès, utilise le code SVG de la section 3, sans le modifier.
- Écris le nom du produit « Calepin Notes » dans les phrases, et « calepin notes » en minuscules uniquement dans le logo.
- En cas de doute entre deux options, choisis la plus claire, la plus ronde et la plus aérée.

## 9. Points ouverts

- Nom « Calepin Notes » : marques (INPI, EUIPO) et domaines non vérifiés. Le mot « Calepin » est déjà utilisé par d'autres projets, dont au moins une application de notes : risque de confusion à faire évaluer avant la commercialisation.
- Logo : ressemblance avec des logos existants non vérifiée. Un carré arrondi portant deux lignes est un motif courant.
- Illustrations, ton rédactionnel et iconographie détaillée : non définis à ce jour.
