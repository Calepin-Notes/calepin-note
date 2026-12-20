import type { Locale } from '../links'

/**
 * Texts of the site, per locale. `{name}` and `{macos}` are replaced by the
 * product name and the oldest macOS of the brand file (never written here).
 */
const fr = {
  meta: {
    title: '{name} : vos notes Markdown, partout, même hors ligne',
    description:
      "Application de notes en Markdown qui marche hors ligne, se synchronise entre vos appareils et s'ouvre à vos agents IA. Sur le web et sur Mac.",
  },
  nav: {
    skip: 'Aller au contenu',
    openApp: "Ouvrir l'app",
    language: 'English',
    languageLabel: 'Read this page in English',
  },
  hero: {
    title: 'Vos notes Markdown, partout, même hors ligne.',
    lead: "Écrivez en Markdown, retrouvez tout en un raccourci, continuez sans réseau : vos notes se synchronisent dès que vous êtes en ligne. Dans le navigateur ou sur votre Mac.",
    download: 'Télécharger pour macOS',
    openWeb: 'Ouvrir la version web',
    requirements: 'macOS {macos} ou plus récent, Mac avec puce Apple (M1 ou plus récent).',
    sample: {
      heading: 'Idées du jour',
      done: 'Relire le plan',
      todo: "Écrire l'intro",
      bold: 'hors ligne',
      rest: ', puis synchro',
      quote: 'Une note, partout.',
    },
  },
  features: {
    title: 'Pensé pour écrire, pas pour gérer',
    items: [
      {
        title: 'Markdown, simplement',
        text: 'Un éditeur rapide avec aperçu, coloration du code, tableaux, cases à cocher et images.',
      },
      {
        title: 'Hors ligne d’abord',
        text: 'Vos notes vivent sur votre appareil. Sans réseau, tout marche ; la synchronisation reprend toute seule.',
      },
      {
        title: 'Sur tous vos appareils',
        text: 'Ordinateur, tablette, téléphone : la version web s’installe comme une app, et vos notes vous suivent.',
      },
      {
        title: 'Ouvert à vos agents IA',
        text: 'Un serveur MCP intégré laisse Claude, Codex ou votre agent lire et écrire dans les carnets que vous autorisez.',
      },
      {
        title: 'Tout retrouver',
        text: 'Recherche plein texte, palette de commandes, carnets, tags et modèles de notes.',
      },
      {
        title: 'Vos données restent à vous',
        text: 'Hébergé en France, export complet de vos notes, double authentification, partage par lien quand vous le décidez.',
      },
    ],
  },
  desktop: {
    title: "L'app Mac",
    text: 'Une fenêtre à part, une icône dans la barre des menus, un raccourci global pour noter une idée sans quitter ce que vous faites.',
    firstLaunchTitle: 'Premier lancement',
    firstLaunch: [
      "Ouvrez le fichier .dmg et glissez l'application dans le dossier Applications.",
      "L'application n'est pas encore signée par Apple : au premier lancement, macOS la bloque. Cliquez sur Terminé.",
      'Ouvrez Réglages Système › Confidentialité et sécurité, puis cliquez sur Ouvrir quand même en bas de la page.',
      'Les lancements suivants se font normalement.',
    ],
    allReleases: 'Toutes les versions',
  },
  web: {
    title: 'Ou directement dans le navigateur',
    text: "Rien à installer : créez un compte et commencez à écrire. La version web marche aussi hors ligne une fois ouverte.",
    signUp: 'Créer un compte',
  },
  footer: {
    legal: 'Mentions légales',
    privacy: 'Confidentialité',
    terms: 'Conditions d’utilisation',
    source: 'Code source',
  },
}

type Messages = typeof fr

const en: Messages = {
  meta: {
    title: '{name}: your Markdown notes, everywhere, even offline',
    description:
      'A Markdown notes app that works offline, syncs across your devices and opens up to your AI agents. On the web and on the Mac.',
  },
  nav: {
    skip: 'Skip to content',
    openApp: 'Open the app',
    language: 'Français',
    languageLabel: 'Lire cette page en français',
  },
  hero: {
    title: 'Your Markdown notes, everywhere, even offline.',
    lead: 'Write in Markdown, find anything with one shortcut, keep going without a network: your notes sync as soon as you are back online. In the browser or on your Mac.',
    download: 'Download for macOS',
    openWeb: 'Open the web app',
    requirements: 'macOS {macos} or later, Mac with Apple silicon (M1 or later).',
    sample: {
      heading: 'Ideas of the day',
      done: 'Review the plan',
      todo: 'Write the intro',
      bold: 'offline',
      rest: ', then sync',
      quote: 'One note, everywhere.',
    },
  },
  features: {
    title: 'Made for writing, not for managing',
    items: [
      {
        title: 'Markdown, simply',
        text: 'A fast editor with preview, code highlighting, tables, checkboxes and images.',
      },
      {
        title: 'Offline first',
        text: 'Your notes live on your device. Without a network everything works; sync picks up on its own.',
      },
      {
        title: 'On all your devices',
        text: 'Computer, tablet, phone: the web app installs like an app, and your notes follow you.',
      },
      {
        title: 'Open to your AI agents',
        text: 'A built-in MCP server lets Claude, Codex or your own agent read and write the notebooks you allow.',
      },
      {
        title: 'Find everything',
        text: 'Full-text search, command palette, notebooks, tags and note templates.',
      },
      {
        title: 'Your data stays yours',
        text: 'Hosted in France, full export of your notes, two-factor authentication, sharing by link when you decide.',
      },
    ],
  },
  desktop: {
    title: 'The Mac app',
    text: 'A window of its own, an icon in the menu bar, a global shortcut to jot down an idea without leaving what you are doing.',
    firstLaunchTitle: 'First launch',
    firstLaunch: [
      'Open the .dmg file and drag the app to the Applications folder.',
      'The app is not signed by Apple yet: macOS blocks it on its first launch. Click Done.',
      'Open System Settings › Privacy & Security, then click Open Anyway at the bottom of the page.',
      'Later launches work normally.',
    ],
    allReleases: 'All versions',
  },
  web: {
    title: 'Or right in the browser',
    text: 'Nothing to install: create an account and start writing. Once opened, the web app works offline too.',
    signUp: 'Create an account',
  },
  footer: {
    legal: 'Legal notice',
    privacy: 'Privacy',
    terms: 'Terms of use',
    source: 'Source code',
  },
}

export const messages: Record<Locale, Messages> = { fr, en }

type BrandValues = { name: string; desktopMinimumSystemVersion: string }

/** Replaces `{name}` and `{macos}` (`12.0` reads `12`) with values of the brand file. */
export function format(text: string, brand: BrandValues): string {
  return text
    .replaceAll('{name}', brand.name)
    .replaceAll('{macos}', brand.desktopMinimumSystemVersion.replace(/\.0$/, ''))
}
