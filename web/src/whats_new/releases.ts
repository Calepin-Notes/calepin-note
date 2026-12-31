import type { Locale } from '@calepin/shared'

/** What one release changes for its users. */
export interface WhatsNewRelease {
  /** Version of the release to come, `X.Y.Z` (see docs/release.md). */
  version: string
  /** Day of the release, `YYYY-MM-DD`. */
  date: string
  /** Two to five short sentences, the same points in each language. */
  items: Record<Locale, readonly string[]>
}

/**
 * "What's new" (SPEC §8.9): short texts for the users, not for developers
 * (those read `docs/changelog/`). One entry per release worth announcing,
 * newest first, written before the release: `pnpm release` stops without
 * one, `--skip-whats-new` releases a fix that announces nothing.
 */
export const whatsNewReleases: readonly WhatsNewRelease[] = [
  {
    version: '0.6.0',
    date: '2026-12-31',
    items: {
      en: [
        'Moved a note to the trash by mistake? Undo it right away, or restore it in one click from the trash.',
        'Import your notes by dropping files, folders or a .zip archive in Settings › Notes.',
        'Choose the color of each tag from its menu in the sidebar.',
        'AI assistant: your prompts and settings follow your account on every device. Your API key stays on each device.',
        'AI agents: cut off their access to your notes with one switch in Settings, and see when each was last active.',
      ],
      fr: [
        'Une note mise à la corbeille par erreur ? Annulez aussitôt, ou restaurez-la d’un clic depuis la corbeille.',
        'Importez vos notes en déposant des fichiers, des dossiers ou une archive .zip dans Réglages › Notes.',
        'Choisissez la couleur de chaque tag depuis son menu dans la barre latérale.',
        'Assistant IA : vos prompts et réglages suivent votre compte sur tous vos appareils. Votre clé d’API reste sur chaque appareil.',
        'Agents IA : coupez leur accès à vos notes d’un seul interrupteur dans les réglages, et voyez leur dernière activité.',
      ],
    },
  },
  {
    version: '0.5.0',
    date: '2026-12-28',
    items: {
      en: [
        'The desktop app now updates itself: a new version downloads in the background and installs when you quit.',
        'On Linux, the .deb package is the exception: download each new version yourself. The AppImage updates itself.',
      ],
      fr: [
        'L’application de bureau se met désormais à jour seule : la nouvelle version se télécharge en arrière-plan et s’installe quand vous quittez.',
        'Sous Linux, le paquet .deb fait exception : téléchargez vous-même chaque nouvelle version. L’AppImage se met à jour seule.',
      ],
    },
  },
  {
    version: '0.4.0',
    date: '2026-12-28',
    items: {
      en: [
        'Desktop app: now also for Intel Macs, and in beta for Windows and Linux.',
        'Markdown ZIP exports include the images of your notes.',
        'The sync indicator shows the images still to send. If one is refused, you can see which and try again.',
        'Images used nowhere for 30 days (notes, history, templates) are now deleted and free up space.',
        'Fixed: text typed while another note was opening could be lost.',
      ],
      fr: [
        'Application de bureau : disponible aussi pour les Mac Intel et, en bêta, pour Windows et Linux.',
        'L’export ZIP en Markdown contient les images de vos notes.',
        'L’indicateur de synchronisation montre les images encore à envoyer. Si l’une est refusée, vous voyez laquelle et pouvez réessayer.',
        'Les images qui ne servent plus nulle part depuis 30 jours (notes, historique, modèles) sont supprimées et libèrent de l’espace.',
        'Corrigé : le texte tapé pendant l’ouverture d’une autre note pouvait être perdu.',
      ],
    },
  },
]
