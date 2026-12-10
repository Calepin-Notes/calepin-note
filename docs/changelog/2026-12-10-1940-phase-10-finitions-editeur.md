# 2026-12-10 : phase 10, extraits GitHub, titres d'URL et statistiques d'activité (#103)

## Extraits de code GitHub (SPEC §8.3)

- Un paragraphe fait d'un seul permalien GitHub (`https://github.com/<owner>/<repo>/blob/<ref>/<chemin>#L10-L20`) s'affiche dans l'aperçu comme un bloc de code : lignes citées, numérotation réelle, coloration, bouton de copie, en-tête qui renvoie vers GitHub. Un lien dans une phrase reste un lien.
- Le fichier est lu par le navigateur sur `raw.githubusercontent.com`, sans cookie ni referrer ; dépôts publics seulement, aucun jeton, aucun code serveur. Limites : 2 Mo par fichier, 200 lignes par extrait, 10 s.
- Cache local : table Dexie `github_snippets` (version 7), hors synchronisation. Un extrait sur un SHA n'est jamais relu ; sur une branche ou un tag, il est rafraîchi après 24 h. Hors ligne, l'extrait en cache s'affiche ; sinon le lien reste, avec un message. 200 extraits conservés au plus.
- Export HTML : un extrait en cache est intégré comme code ; sinon le lien est conservé. L'export ne sort jamais sur le réseau.
- Helpers partagés : `parseGithubPermalink`, `githubRawUrl`, `githubSnippetKey`, `extractGithubSnippet` (`shared/src/helpers/github_permalink.ts`).

## Collage d'URL avec titre (SPEC §8.2)

- Coller une adresse http(s) seule, sans sélection, l'insère aussitôt ; une bulle propose le format : « Lien avec titre » (défaut), « Adresse seule », « Entre chevrons ». Taper, déplacer le curseur ou Échap garde le défaut ; Alt+F10 donne le focus à la bulle.
- Le titre est lu en arrière-plan : l'adresse devient `[Titre](url)` si elle n'a pas été modifiée entre-temps. Pas de titre, erreur, hors ligne ou 8 s dépassées : l'adresse reste telle quelle, sans message. Le remplacement est une étape d'annulation à part.
- Collage ordinaire conservé dans le code, dans un lien ou une image existants, avec plusieurs curseurs, et pour un permalien GitHub seul sur sa ligne.
- Réglage par appareil « Titre des liens collés » (options d'affichage de l'éditeur), activé par défaut : `fetchUrlTitles` dans `EditorPreferences`. Désactivé : aucune requête.
- Nouvelle route `POST /api/url-title` (session, CSRF), corps `{ url }`, réponse `{ title: string | null }`, toujours 200 hors validation (422). Limites : 30/min par compte, 60/min par adresse IP.
- Garde anti-SSRF (`PageFetcher`) : http/https, ports 80/443, pas d'identifiants ; l'hôte est résolu une fois, toutes ses adresses doivent être publiques, la connexion se fait vers l'adresse vérifiée (pas de seconde résolution) ; 3 redirections au plus, chacune revérifiée ; 5 s en tout, 256 Ko lus, HTML seulement, pas de décompression. Aucun cookie ni en-tête du client n'est transmis.
- Rien n'est journalisé : ni l'adresse, ni l'hôte, ni le titre.

## Statistiques d'activité (SPEC §8.4)

- Nouvelle page `/stats` (lien dans la barre latérale, commande « Ouvrir les statistiques d'activité ») : notes créées, tâches cochées, série en cours, plus longue série, et une grille de 52 semaines avec le choix Tout / Notes / Tâches.
- La grille est un tableau navigable au clavier (flèches, Début, Fin) ; chaque jour a un nom accessible complet ; les jours vides et actifs se distinguent sans la couleur. Sur téléphone, elle défile dans son cadre.
- Notes créées : comptées localement depuis Dexie (`created_at`, corbeille comprise, notes supprimées exclues). Les jours sont ceux de l'appareil.
- Tâches cochées : nouvelle route `GET /api/stats/task-checks?since=` (session, en-tête d'utilisateur attendu), qui compare chaque révision d'une note à la précédente. La plus ancienne révision conservée sert de référence et ne compte rien. `since` est inclusif ; réponse `{ checks: [{ id, at, count }], next_since, has_more }`, 5000 révisions lues au plus par appel. Limites : 30/min par compte, 60/min par adresse IP.
- Cache local : table Dexie `task_checks` (version 8), hors synchronisation ; curseur et date de mise à jour dans `sync_state`. Hors ligne, la page affiche le dernier résultat connu.
- Migration : index `(user_id, created_at, id)` sur `note_revisions`.
- Helpers partagés : `countNewlyCheckedTasks`, `markdownTasks` (`helpers/task_checks.ts`, repris par la SPA à la place de sa copie), `activityGrid`, `activityStreaks`, `countByDay`, `localDayKey` (`helpers/activity.ts`) ; styles de date `dateLong`, `weekdayShort`, `monthShort`.

## Tests

- Partagé : 284 tests. Serveur : 745 (adresses publiques et non publiques, redirections, résolution unique, délais, cloisonnement des statistiques, limites de débit). Web : 2365.
- Playwright : `github_snippets.spec.ts`, `url_paste.spec.ts`, `stats.spec.ts`, page de statistiques ajoutée au contrôle axe.

## Limites connues

- Extraits GitHub : dépôts privés non pris en charge ; pas de réglage pour empêcher le chargement automatique.
- Titres : une page qui ne répond qu'en gzip ou brotli ne donne pas de titre ; le HTTPS de `PageFetcher` n'a pas de test automatisé.
- Statistiques : une tâche cochée dans une note purgée depuis reste en cache jusqu'à sortir de la fenêtre de 52 semaines.
