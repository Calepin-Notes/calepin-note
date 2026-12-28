# 2026-12-28 : signature Apple et notarisation de l'application Mac, prêtes à activer (#115)

- Le workflow **Release** signe les deux `.dmg` avec un certificat « Developer ID Application » et fait notariser l'application par Apple, dès que cinq secrets sont en place : `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_PRIVATE_KEY`. Ils ne sont donnés qu'aux builds macOS.
- Tout ou rien (`resolveAppleSigning()` dans `desktop/scripts/tauri_config.mjs`) : sans aucun secret, signature ad hoc comme avant ; s'il en manque une partie, le build s'arrête et nomme ce qui manque.
- Après un build signé, le job vérifie l'application contenue dans le `.dmg` (`codesign`, `stapler`, `spctl`) : une application que macOS bloquerait n'est pas publiée.
- Les notes de release ne disent plus que l'application n'est pas signée ; elles renvoient à la procédure de premier lancement.
- Guide : `docs/release.md`, section « Signature Apple (macOS) » (et `docs/release.en.md`).
- Reste à faire après la première version signée : retirer « Ouvrir quand même » du README, de `docs/desktop-release.md` et du site.
- Non testé ici : la signature et la notarisation réelles, qui demandent un Mac et le compte Apple Developer.
