# 2026-12-30 04:00 : une image trop grande est refusée avant d'être décodée (#88)

- **Avant** : la limite de 50 millions de pixels était vérifiée après le décodage. Une image énorme pouvait donc épuiser la mémoire avant d'être refusée.
- **Taille lue dans l'en-tête** : `readImageSize` (`web/src/helpers/image_header.ts`) lit la largeur et la hauteur dans les premiers octets utiles du fichier, pour PNG, JPEG, GIF, WebP, BMP, HEIC et AVIF. Au-delà de la limite, l'image est refusée sans être décodée. Les autres formats (TIFF, ICO) gardent la vérification après décodage, qui reste aussi en place pour un fichier dont l'en-tête ment.
- **GIF fixe trop lourd** : `isAnimatedGif` compte les images du fichier. Un GIF fixe à redimensionner ou trop lourd est maintenant réencodé en WebP, comme une autre image. Un GIF animé trop lourd reste refusé, car le réencoder figerait l'animation.
- **Message** : « est trop volumineux, même redimensionné : réduisez-le d'abord », juste aussi pour une image refusée avant redimensionnement.
- Les mêmes règles valent partout où une image entre dans l'app : collage, dépôt, sélecteur, import et serveur local de l'app de bureau.
