import type { Locale } from '../links'
import { frenchSpacing } from './typography'

/** Drawing of a feature or of a template, picked by `components/FeatureIcon.astro`. */
export type FeatureIconName =
  | 'templates'
  | 'notebooks'
  | 'history'
  | 'transfer'
  | 'security'
  | 'statistics'
  | 'presentation'
  | 'plugins'
  | 'context'
  | 'plan'
  | 'research'
  | 'handoff'
  | 'task'

/**
 * Texts of the site, per locale. `{name}` and `{macos}` are replaced by the
 * product name and the oldest macOS of the brand file (never written here).
 * The `mock` parts are the contents of the app mockups of each scene.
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
    scenes: 'Fonctionnalités',
    agents: 'Agents IA',
    themes: 'Thèmes',
    download: 'Télécharger',
    faq: 'Questions',
    menu: 'Menu',
  },
  hero: {
    eyebrow: 'Notes Markdown · hors ligne · agents IA',
    title: 'Vos notes Markdown, partout, même hors ligne.',
    lead: 'Écrivez en Markdown, retrouvez tout en un raccourci, continuez sans réseau : vos notes se synchronisent dès que vous êtes en ligne. Et vos agents IA y retrouvent le contexte de vos projets.',
    signUp: 'Créer un compte gratuit',
    download: 'Télécharger l’app',
    openWeb: 'Ouvrir la version web',
    requirements: 'macOS {macos} ou plus récent. Windows et Linux en bêta.',
  },
  mock: {
    sidebar: {
      all: 'Toutes les notes',
      templates: 'Modèles',
      notebooks: 'Carnets',
      inbox: 'Boîte de réception',
      projects: 'Projets',
      travel: 'Voyages',
      status: 'Statut',
      active: 'Actif',
      onHold: 'En attente',
      completed: 'Terminé',
      agents: 'Agents IA',
      agentActivity: 'Claude Code · il y a 2 min',
      synced: 'Synchronisé',
    },
    search: 'Rechercher',
    notes: [
      { title: 'Lancement de la v2', excerpt: 'Checklist de mise en ligne, annonce…', tag: 'projet' },
      { title: 'Réunion produit', excerpt: 'Décisions : garder le mode hors ligne…', tag: 'réunion' },
      { title: 'Lisbonne en mars', excerpt: 'Vols, quartier de l’Alfama, pastéis…', tag: 'voyage' },
      { title: 'Idées d’articles', excerpt: 'Pourquoi j’écris tout en Markdown…', tag: 'écriture' },
    ],
    editor: {
      title: 'Lancement de la v2',
      lines: [
        '# Lancement de la v2',
        '',
        '## Avant la mise en ligne',
        '- [x] Relire les textes du site',
        '- [x] Tester le mode hors ligne',
        '- [ ] Écrire l’annonce',
        '',
        '> Une note, partout.',
      ],
    },
  },
  pauseMotion: 'Mettre les animations en pause',
  agentsLink: 'Tout sur les agents IA : contexte de projet, connexion, sécurité',
  scenes: {
    write: {
      eyebrow: 'Écrire',
      title: 'Le Markdown se met en forme sous vos yeux.',
      text: 'Tapez d’un côté, lisez de l’autre. Titres, listes de tâches, blocs de code colorés, tableaux, formules et diagrammes : le rendu suit chaque frappe.',
      bullets: ['Coloration de plus de 100 langages', 'Formules KaTeX et diagrammes Mermaid', 'Images et pièces jointes glissées dans la note'],
      mock: {
        file: 'Débounce de la recherche',
        source: ['## Corriger la recherche', 'Attendre la fin de la frappe :', '```ts', 'const query = debounce(search, 300)', '```', '- [x] Ajouter un test'],
        heading: 'Corriger la recherche',
        paragraph: 'Attendre la fin de la frappe :',
        task: 'Ajouter un test',
      },
    },
    offline: {
      eyebrow: 'Hors ligne',
      title: 'Dans le train, dans l’avion, au fond du jardin.',
      text: 'Vos notes vivent d’abord sur votre appareil. Sans réseau, vous continuez d’écrire comme si de rien n’était ; dès que la connexion revient, tout se synchronise tout seul.',
      bullets: ['Rien à faire, aucun bouton « enregistrer »', 'Les modifications en attente sont gardées en lieu sûr', 'Les conflits sont résolus sans perdre une ligne'],
      mock: {
        trip: 'Paris → Lyon · 14:32',
        offline: 'Hors ligne',
        syncing: 'Synchronisation…',
        synced: 'Synchronisé',
        pending: '3 modifications en attente',
        title: 'Notes de lecture',
        lines: ['Chapitre 4 : le temps long.', 'Idée : relier ça au projet d’atelier.', 'À relire au retour.'],
      },
    },
    agents: {
      eyebrow: 'Agents IA',
      title: 'Vos agents gardent la mémoire de vos projets.',
      text: 'Plans, décisions, recherches : Claude Code, Codex et vos autres agents les lisent et les écrivent dans un carnet commun, par le serveur MCP intégré. D’une session à l’autre et d’un dépôt à l’autre, plus besoin de tout réexpliquer.',
      bullets: [
        'Un carnet par projet, partagé par tous vos agents',
        'Une commande à copier pour connecter Claude Code ou Codex',
        'Un jeton par agent, en lecture seule si vous voulez, révocable à tout moment',
        'Les dernières notes lues et écrites par vos agents, dans la barre latérale',
      ],
      mock: {
        terminal: 'Terminal',
        prompt: 'Résume la réunion et range-la dans Projets',
        tool: 'calepin · create_note',
        done: 'Note « Réunion produit — 18 déc. » créée',
        newNote: 'Réunion produit — 18 déc.',
        newExcerpt: 'Résumé : trois décisions, deux suites…',
        by: 'par Claude Code',
      },
    },
    devices: {
      eyebrow: 'Partout',
      title: 'Commencée sur le Mac, finie dans le métro.',
      text: 'La même note sur votre ordinateur, votre tablette et votre téléphone. La version web s’installe comme une app et marche, elle aussi, hors ligne.',
      bullets: ['Synchronisation en temps réel entre vos appareils', 'Interface pensée pour le téléphone et le clavier tactile', 'Thème clair, sombre et palettes de couleurs'],
      mock: {
        title: 'Courses du week-end',
        lines: ['- [x] Pain', '- [ ] Tomates', '- [ ] Fleurs pour Léa'],
        added: '- [ ] Café',
      },
    },
    keyboard: {
      eyebrow: 'Clavier',
      title: 'Tout est à un raccourci.',
      text: 'La palette de commandes trouve une note, un carnet, un tag ou une action en quelques lettres. Sur Mac, un raccourci global ouvre une note rapide sans quitter ce que vous faites.',
      bullets: ['Palette de commandes et recherche plein texte', 'Raccourcis personnalisables', 'Note rapide depuis n’importe quelle app (Mac)'],
      mock: {
        query: 'nouv',
        placeholder: 'Chercher… (> commandes, / carnets, # tags)',
        rows: ['Nouvelle note', 'Nouvelle note depuis un modèle', 'Nouveau carnet', 'Parcourir la galerie de modèles'],
        kind: 'Commande',
      },
    },
    share: {
      eyebrow: 'Partager',
      title: 'Un lien, et votre note est en ligne.',
      text: 'Partagez une note par un lien public quand vous le décidez, et retirez-le d’un clic. Le lecteur voit une page propre, sans compte à créer.',
      bullets: ['Lien public activé ou retiré à tout moment', 'Page de lecture claire, sur téléphone aussi', 'Le reste de vos notes reste privé'],
      mock: {
        share: 'Partager par lien',
        public: 'Lien public',
        copied: 'Lien copié',
        title: 'Itinéraire Lisbonne',
        lines: ['Jour 1 : Alfama et miradouros', 'Jour 2 : Belém, pastéis de nata', 'Jour 3 : Sintra en train'],
      },
    },
    themes: {
      eyebrow: 'Thèmes',
      title: 'Essayez les couleurs, ici même.',
      text: 'Voici les thèmes de l’app. Choisissez une carte : toute cette page prend ses couleurs, comme le feront vos notes.',
      bullets: ['Chaque thème en clair et en sombre', 'Votre palette vous suit sur tous vos appareils', 'Mode clair, sombre, ou celui de votre système'],
      mock: {
        family: 'Thème de couleurs',
        mode: 'Clair ou sombre',
        light: 'Clair',
        dark: 'Sombre',
        sample: { heading: 'Notes de réunion', bold: 'Gras', code: 'code', link: 'lien', quote: 'Une citation à retenir' },
      },
    },
  },
  features: {
    title: 'Et tout le reste, déjà là',
    items: [
      { icon: 'templates', title: 'Modèles de notes', text: 'Une galerie de modèles par thème : réunion, journal, projet, voyage…' },
      { icon: 'notebooks', title: 'Carnets, tags et statuts', text: 'Carnets imbriqués, tags et statuts Actif, En attente, Terminé.' },
      { icon: 'history', title: 'Historique', text: 'Revenez à une version précédente d’une note.' },
      { icon: 'transfer', title: 'Import et export', text: 'Importez vos fichiers Markdown ou HTML, exportez tout en ZIP.' },
      { icon: 'security', title: 'Double authentification', text: 'Application TOTP et codes de secours pour votre compte.' },
      { icon: 'statistics', title: 'Statistiques', text: 'Votre activité d’écriture, jour après jour.' },
      { icon: 'presentation', title: 'Mode présentation', text: 'Une note devient un diaporama, en plein écran (Mac).' },
      { icon: 'plugins', title: 'Plugins', text: 'Vos propres commandes, styles et extensions de l’éditeur (Mac).' },
    ] satisfies { icon: FeatureIconName; title: string; text: string }[],
  },
  steps: {
    title: 'Prêt en trois étapes',
    items: [
      { title: 'Créez un compte', text: 'Une adresse e-mail, un mot de passe, c’est parti.' },
      { title: 'Écrivez', text: 'Dans le navigateur ou sur votre Mac, avec ou sans réseau.' },
      { title: 'Connectez vos agents', text: 'Copiez la commande de connexion dans Claude Code ou Codex.' },
    ],
  },
  desktop: {
    title: "L'app Mac",
    appleSilicon: 'Mac avec puce Apple',
    intel: 'Mac Intel',
    requirements: 'macOS {macos} ou plus récent. Puce Apple : M1 ou plus récent. Pour savoir : menu Pomme › À propos de ce Mac.',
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
  otherSystems: {
    title: 'Windows et Linux (bêta)',
    text: 'La même application, en version de test : dites-nous ce qui ne va pas.',
    windows: 'Windows (.exe)',
    appImage: 'Linux (AppImage)',
    deb: 'Debian, Ubuntu (.deb)',
    firstLaunchTitle: 'Premier lancement',
    firstLaunch: [
      'Windows : l’installateur n’est pas encore signé. Si SmartScreen s’affiche, cliquez sur Informations complémentaires, puis sur Exécuter quand même.',
      'AppImage : rendez le fichier exécutable (Propriétés › Permissions), puis ouvrez-le.',
      '.deb : ouvrez-le avec votre logithèque. Il faut Ubuntu 22.04, Debian 12 ou plus récent.',
    ],
  },
  web: {
    title: 'Ou directement dans le navigateur',
    text: 'Rien à installer : créez un compte et commencez à écrire. La version web marche aussi hors ligne une fois ouverte.',
    signUp: 'Créer un compte',
  },
  faq: {
    title: 'Questions fréquentes',
    items: [
      {
        question: 'Est-ce gratuit ?',
        answer: 'Oui. Le service est gratuit, sans paiement. L’offre comporte des limites, notamment l’espace des pièces jointes et le nombre de requêtes.',
      },
      {
        question: 'Où sont stockées mes notes ?',
        answer: 'D’abord sur votre appareil, puis sur notre serveur hébergé en France pour la synchronisation. Vous pouvez tout exporter en ZIP (Markdown et pièces jointes) à tout moment.',
      },
      {
        question: 'Ça marche vraiment sans connexion ?',
        answer: 'Oui. Une fois l’app ouverte, vous lisez, écrivez et organisez vos notes sans réseau. Les modifications partent au retour de la connexion.',
      },
      {
        question: 'Quels agents IA puis-je connecter ?',
        answer: 'Claude Code, Codex et tout client MCP qui accepte un serveur HTTP avec un jeton. Vous créez un jeton dans les réglages, copiez la commande de connexion, et vous pouvez le révoquer à tout moment.',
      },
      {
        question: 'Et sur Windows, Linux ou téléphone ?',
        answer: 'L’app de bureau existe aussi pour Windows et Linux, en bêta. Sur téléphone, la version web s’installe comme une app depuis le navigateur et marche hors ligne.',
      },
      {
        question: 'Pourquoi macOS bloque-t-il l’app au premier lancement ?',
        answer: 'L’app n’est pas encore signée par Apple. Il suffit de l’autoriser une fois dans Réglages Système › Confidentialité et sécurité (voir « Premier lancement » plus haut).',
      },
    ],
  },
  cta: {
    title: 'Vos notes vous attendent.',
    text: 'Gratuit, hors ligne, prêt pour vos agents.',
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
    scenes: 'Features',
    agents: 'AI agents',
    themes: 'Themes',
    download: 'Download',
    faq: 'Questions',
    menu: 'Menu',
  },
  hero: {
    eyebrow: 'Markdown notes · offline · AI agents',
    title: 'Your Markdown notes, everywhere, even offline.',
    lead: 'Write in Markdown, find anything with one shortcut, keep going without a network: your notes sync as soon as you are back online. And your AI agents find the context of your projects there.',
    signUp: 'Create a free account',
    download: 'Download the app',
    openWeb: 'Open the web app',
    requirements: 'macOS {macos} or later. Windows and Linux in beta.',
  },
  mock: {
    sidebar: {
      all: 'All notes',
      templates: 'Templates',
      notebooks: 'Notebooks',
      inbox: 'Inbox',
      projects: 'Projects',
      travel: 'Travel',
      status: 'Status',
      active: 'Active',
      onHold: 'On hold',
      completed: 'Completed',
      agents: 'AI agents',
      agentActivity: 'Claude Code · 2 min ago',
      synced: 'Synced',
    },
    search: 'Search',
    notes: [
      { title: 'Launching v2', excerpt: 'Go-live checklist, announcement…', tag: 'project' },
      { title: 'Product meeting', excerpt: 'Decisions: keep offline mode…', tag: 'meeting' },
      { title: 'Lisbon in March', excerpt: 'Flights, Alfama district, pastéis…', tag: 'travel' },
      { title: 'Article ideas', excerpt: 'Why I write everything in Markdown…', tag: 'writing' },
    ],
    editor: {
      title: 'Launching v2',
      lines: [
        '# Launching v2',
        '',
        '## Before going live',
        '- [x] Proofread the site copy',
        '- [x] Test offline mode',
        '- [ ] Write the announcement',
        '',
        '> One note, everywhere.',
      ],
    },
  },
  pauseMotion: 'Pause the animations',
  agentsLink: 'All about AI agents: project context, connection, security',
  scenes: {
    write: {
      eyebrow: 'Write',
      title: 'Markdown takes shape as you type.',
      text: 'Type on one side, read on the other. Headings, task lists, highlighted code blocks, tables, formulas and diagrams: the preview follows every keystroke.',
      bullets: ['Highlighting for over 100 languages', 'KaTeX formulas and Mermaid diagrams', 'Images and attachments dropped into the note'],
      mock: {
        file: 'Debounce the search',
        source: ['## Fix the search', 'Wait until typing stops:', '```ts', 'const query = debounce(search, 300)', '```', '- [x] Add a test'],
        heading: 'Fix the search',
        paragraph: 'Wait until typing stops:',
        task: 'Add a test',
      },
    },
    offline: {
      eyebrow: 'Offline',
      title: 'On the train, on the plane, at the end of the garden.',
      text: 'Your notes live on your device first. Without a network you keep writing as if nothing happened; as soon as the connection is back, everything syncs on its own.',
      bullets: ['Nothing to do, no “save” button', 'Pending changes are kept safe', 'Conflicts are resolved without losing a line'],
      mock: {
        trip: 'Paris → Lyon · 2:32 pm',
        offline: 'Offline',
        syncing: 'Syncing…',
        synced: 'Synced',
        pending: '3 pending changes',
        title: 'Reading notes',
        lines: ['Chapter 4: the long view.', 'Idea: link this to the workshop project.', 'Read again when back.'],
      },
    },
    agents: {
      eyebrow: 'AI agents',
      title: 'Your agents keep the memory of your projects.',
      text: 'Plans, decisions, research: Claude Code, Codex and your other agents read and write them in one shared notebook, through the built-in MCP server. From one session or repository to the next, no more explaining everything again.',
      bullets: [
        'One notebook per project, shared by all your agents',
        'One command to copy to connect Claude Code or Codex',
        'One token per agent, read-only if you like, revoked at any time',
        'The latest notes your agents read and wrote, in the sidebar',
      ],
      mock: {
        terminal: 'Terminal',
        prompt: 'Summarize the meeting and file it under Projects',
        tool: 'calepin · create_note',
        done: 'Note “Product meeting — Dec 18” created',
        newNote: 'Product meeting — Dec 18',
        newExcerpt: 'Summary: three decisions, two follow-ups…',
        by: 'by Claude Code',
      },
    },
    devices: {
      eyebrow: 'Everywhere',
      title: 'Started on the Mac, finished on the subway.',
      text: 'The same note on your computer, your tablet and your phone. The web app installs like an app and works offline too.',
      bullets: ['Real-time sync across your devices', 'Designed for phones and touch keyboards', 'Light and dark themes, color palettes'],
      mock: {
        title: 'Weekend groceries',
        lines: ['- [x] Bread', '- [ ] Tomatoes', '- [ ] Flowers for Léa'],
        added: '- [ ] Coffee',
      },
    },
    keyboard: {
      eyebrow: 'Keyboard',
      title: 'Everything is one shortcut away.',
      text: 'The command palette finds a note, a notebook, a tag or an action in a few letters. On the Mac, a global shortcut opens a quick note without leaving what you are doing.',
      bullets: ['Command palette and full-text search', 'Customizable shortcuts', 'Quick note from any app (Mac)'],
      mock: {
        query: 'new',
        placeholder: 'Search… (> commands, / notebooks, # tags)',
        rows: ['New note', 'New note from a template', 'New notebook', 'Browse the template gallery'],
        kind: 'Command',
      },
    },
    share: {
      eyebrow: 'Share',
      title: 'One link, and your note is online.',
      text: 'Share a note through a public link when you decide, and take it down in one click. Readers see a clean page, no account needed.',
      bullets: ['Public link turned on or off at any time', 'Clean reading page, on phones too', 'The rest of your notes stays private'],
      mock: {
        share: 'Share by link',
        public: 'Public link',
        copied: 'Link copied',
        title: 'Lisbon itinerary',
        lines: ['Day 1: Alfama and miradouros', 'Day 2: Belém, pastéis de nata', 'Day 3: Sintra by train'],
      },
    },
    themes: {
      eyebrow: 'Themes',
      title: 'Try the colors, right here.',
      text: 'These are the themes of the app. Pick a card: this whole page takes its colors, just as your notes will.',
      bullets: ['Every theme in light and dark', 'Your palette follows you on all your devices', 'Light mode, dark mode, or whatever your system uses'],
      mock: {
        family: 'Color theme',
        mode: 'Light or dark',
        light: 'Light',
        dark: 'Dark',
        sample: { heading: 'Meeting notes', bold: 'Bold', code: 'code', link: 'link', quote: 'A quote to remember' },
      },
    },
  },
  features: {
    title: 'And everything else, already there',
    items: [
      { icon: 'templates', title: 'Note templates', text: 'A gallery of templates by theme: meeting, journal, project, trip…' },
      { icon: 'notebooks', title: 'Notebooks, tags, statuses', text: 'Nested notebooks, tags and Active, On hold, Completed statuses.' },
      { icon: 'history', title: 'History', text: 'Go back to an earlier version of a note.' },
      { icon: 'transfer', title: 'Import and export', text: 'Import your Markdown or HTML files, export everything as a ZIP.' },
      { icon: 'security', title: 'Two-factor authentication', text: 'TOTP app and recovery codes for your account.' },
      { icon: 'statistics', title: 'Statistics', text: 'Your writing activity, day after day.' },
      { icon: 'presentation', title: 'Presentation mode', text: 'A note becomes a slideshow, full screen (Mac).' },
      { icon: 'plugins', title: 'Plugins', text: 'Your own commands, styles and editor extensions (Mac).' },
    ],
  },
  steps: {
    title: 'Ready in three steps',
    items: [
      { title: 'Create an account', text: 'An e-mail address, a password, and you are in.' },
      { title: 'Write', text: 'In the browser or on your Mac, with or without a network.' },
      { title: 'Connect your agents', text: 'Copy the connection command into Claude Code or Codex.' },
    ],
  },
  desktop: {
    title: 'The Mac app',
    appleSilicon: 'Mac with Apple silicon',
    intel: 'Intel Mac',
    requirements: 'macOS {macos} or later. Apple silicon: M1 or later. To find out: Apple menu › About This Mac.',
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
  otherSystems: {
    title: 'Windows and Linux (beta)',
    text: 'The same app, as a test version: tell us what goes wrong.',
    windows: 'Windows (.exe)',
    appImage: 'Linux (AppImage)',
    deb: 'Debian, Ubuntu (.deb)',
    firstLaunchTitle: 'First launch',
    firstLaunch: [
      'Windows: the installer is not signed yet. If SmartScreen shows up, click More info, then Run anyway.',
      'AppImage: make the file executable (Properties › Permissions), then open it.',
      '.deb: open it with your software center. It needs Ubuntu 22.04, Debian 12 or later.',
    ],
  },
  web: {
    title: 'Or right in the browser',
    text: 'Nothing to install: create an account and start writing. Once opened, the web app works offline too.',
    signUp: 'Create an account',
  },
  faq: {
    title: 'Frequently asked questions',
    items: [
      {
        question: 'Is it free?',
        answer: 'Yes. The service is free, no payment. The plan has limits, notably attachment storage and the number of requests.',
      },
      {
        question: 'Where are my notes stored?',
        answer: 'On your device first, then on our server hosted in France for sync. You can export everything as a ZIP (Markdown and attachments) at any time.',
      },
      {
        question: 'Does it really work without a connection?',
        answer: 'Yes. Once the app is open, you read, write and organize your notes without a network. Changes go out when the connection is back.',
      },
      {
        question: 'Which AI agents can I connect?',
        answer: 'Claude Code, Codex and any MCP client that accepts an HTTP server with a token. You create a token in the settings, copy the connection command, and can revoke it at any time.',
      },
      {
        question: 'What about Windows, Linux or phones?',
        answer: 'The desktop app also exists for Windows and Linux, in beta. On a phone, the web app installs like an app from the browser and works offline.',
      },
      {
        question: 'Why does macOS block the app on first launch?',
        answer: 'The app is not signed by Apple yet. Allow it once in System Settings › Privacy & Security (see “First launch” above).',
      },
    ],
  },
  cta: {
    title: 'Your notes are waiting.',
    text: 'Free, offline, ready for your agents.',
  },
  footer: {
    legal: 'Legal notice',
    privacy: 'Privacy',
    terms: 'Terms of use',
    source: 'Source code',
  },
}

export const messages: Record<Locale, Messages> = { fr: frenchSpacing(fr), en }

type BrandValues = { name: string; desktopMinimumSystemVersion: string }

/** Replaces `{name}` and `{macos}` (`12.0` reads `12`) with values of the brand file. */
export function format(text: string, brand: BrandValues): string {
  return text
    .replaceAll('{name}', brand.name)
    .replaceAll('{macos}', brand.desktopMinimumSystemVersion.replace(/\.0$/, ''))
}
