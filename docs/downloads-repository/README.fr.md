# Calepin Notes : téléchargements

*[English version](README.md)*

Installateurs de l'application de bureau Calepin Notes. Le code source n'est pas ici.

**[Télécharger la dernière version](https://github.com/Calepin-Notes/calepin-releases/releases/latest)**. Il vous faut un compte sur [app.calepinnotes.com](https://app.calepinnotes.com).

| Système | Fichier |
| --- | --- |
| Mac avec puce Apple (M1 ou plus récent), macOS 12 ou plus récent | `Calepin-Notes-macOS.dmg` |
| Mac avec processeur Intel, macOS 12 ou plus récent | `Calepin-Notes-macOS-Intel.dmg` |
| Windows 10 ou 11, 64 bits (bêta) | `Calepin-Notes-Windows-setup.exe` |
| Linux x86-64 : Ubuntu 22.04, Debian 12 ou plus récent (bêta) | `Calepin-Notes-Linux.deb` ou `Calepin-Notes-Linux.AppImage` |

## macOS

Ouvrez le `.dmg`, glissez l'application dans **Applications**, puis ouvrez-la depuis ce dossier. Elle n'est pas encore signée par Apple, donc macOS la bloque une fois :

1. Fermez l'avertissement avec **Terminé** (ou **OK**).
2. Ouvrez **Réglages Système › Confidentialité et sécurité**.
3. En bas de la page, cliquez sur **Ouvrir quand même**, puis confirmez.

Si macOS dit que l'application « est endommagée », lancez ceci dans le Terminal, puis rouvrez l'application :

```bash
xattr -dr com.apple.quarantine "/Applications/Calepin Notes.app"
```

## Windows

Ouvrez le fichier `-setup.exe`. L'installateur n'est pas signé : si SmartScreen affiche « Windows a protégé votre ordinateur », cliquez sur **Informations complémentaires**, puis sur **Exécuter quand même**.

## Linux

- **`.deb`** : `sudo apt install ./Calepin-Notes-Linux.deb`
- **`.AppImage`** : `chmod +x Calepin-Notes-Linux.AppImage`, puis ouvrez-le. S'il mentionne FUSE, installez `libfuse2` (`libfuse2t64` depuis Ubuntu 24.04).

## Mises à jour

L'application se met à jour quand vous la quittez. Le `.deb` vous prévient quand une version plus récente est sortie : téléchargez-la et installez-la de la même façon.
