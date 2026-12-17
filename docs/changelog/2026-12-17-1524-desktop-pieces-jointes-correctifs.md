# 2026-12-17

## Bureau : correctifs des pièces jointes du serveur HTTP local (#198)

Suite de la relecture de #201.

- Chaque réponse 413 donne la limite dépassée dans `details.max_bytes` (1 Mo par fichier, ou quota du compte). Une pièce jointe disparue juste après son ajout (déconnexion du compte entre-temps) répond 503 `app_unavailable`, et non plus 404.
- Deux ajouts identiques envoyés en même temps ne stockent qu'une copie : la recherche du même fichier est refaite dans la transaction Dexie d'écriture.
- Le quota du compte est lui aussi vérifié dans cette transaction : deux ajouts envoyés en même temps ne peuvent plus le dépasser à eux deux (413 `attachment_quota_exceeded` pour le second). Vaut aussi pour l'import d'images.
- Correctif : un nom de fichier long dont l'extension s'allonge au réencodage (`.png` → `.webp`) est raccourci pour rester sous 255 caractères, sans couper un caractère en deux (emoji) ; sinon le serveur refusait l'envoi (422) et la pièce jointe, annoncée créée, disparaissait. Vaut aussi pour les images collées ou importées.
- `desktop/README.md` : erreurs de l'API locale complétées (`details.max_bytes`, 503 `app_unavailable`).
