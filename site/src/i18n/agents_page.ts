import type { Locale } from '../links'
import type { FeatureIconName } from './messages'
import { frenchSpacing } from './typography'

/**
 * Texts of the page about AI agents (`/agents/`), per locale. As in
 * `messages.ts`, `{name}` stands for the product name. The connection commands
 * and the rule for the agents are not here: they come from `@calepin/shared`,
 * the very texts the app gives.
 */
const fr = {
  meta: {
    title: 'Agents IA et MCP : la mémoire de vos projets · {name}',
    description:
      'Donnez à Claude Code, Codex et vos autres agents un carnet commun par projet : plans, décisions, recherches et passations, lus et écrits par MCP, sous votre contrôle.',
  },
  hero: {
    eyebrow: 'Agents IA · serveur MCP intégré',
    title: 'La mémoire commune de tous vos agents.',
    lead: 'Un agent oublie tout d’une session à l’autre. Donnez-lui un carnet : il y cherche ce qui est déjà décidé, y écrit son plan et y laisse sa passation. Le suivant reprend là, dans un autre dépôt ou avec un autre outil.',
    signUp: 'Créer un compte',
    connect: 'Voir comment connecter un agent',
    mock: {
      first: 'Claude Code · ~/api',
      firstPrompt: 'Choisis comment paginer l’API',
      firstTool: 'create_note',
      firstDone: 'Décision notée',
      notebook: 'Carnet : Mon projet',
      note: 'Paginer par curseur',
      noteText: 'Pas de numéro de page : la liste change pendant la lecture.',
      tag: 'décision',
      by: 'par Claude Code',
      second: 'Codex · ~/site',
      secondPrompt: 'Affiche la liste des commandes',
      secondTool: 'search_notes',
      secondDone: 'Pagination par curseur, comme décidé',
    },
  },
  context: {
    eyebrow: 'Contexte de projet',
    title: 'Un carnet par projet, pas un plan perdu par dépôt.',
    text: 'Les fichiers ai-plan.md et todo.md restent dans un dépôt et vieillissent sans que personne les relise. Dans un carnet, le contexte est au même endroit pour tous vos agents, et vous le lisez comme n’importe quelle note, y compris sur votre téléphone.',
    bullets: [
      'Une étiquette par type de note : plan, décision, recherche, passation',
      'Un statut qui dit où en est le travail : actif, en attente, terminé',
      'Une recherche plein texte que l’agent peut limiter au carnet du projet',
    ],
    mock: {
      notebook: 'Mon projet',
      notes: [
        { title: 'Contexte du projet', tag: 'contexte', status: 'Actif' },
        { title: 'Plan : page de contact', tag: 'plan', status: 'Actif' },
        { title: 'Paginer par curseur', tag: 'décision', status: 'Terminé' },
        { title: 'Comparer les files d’attente', tag: 'recherche', status: 'Terminé' },
        { title: 'Passation du 18 décembre', tag: 'passation', status: 'En attente' },
      ],
    },
  },
  rule: {
    title: 'Une règle à coller, et vos agents savent où chercher',
    text: 'Dans les réglages, choisissez le carnet du projet : l’app rédige la règle, en français ou en anglais. Collez-la dans le fichier d’instructions du dépôt.',
    points: [
      'Elle donne l’identifiant du carnet : vous pouvez le renommer sans rien casser.',
      'Elle ne contient aucun jeton : vous pouvez la versionner avec le code.',
      'Plusieurs dépôts d’un même projet peuvent partager le même carnet.',
    ],
    file: 'CLAUDE.md ou AGENTS.md',
    notebook: 'Mon projet',
  },
  templates: {
    title: 'Des modèles écrits pour les agents',
    text: 'Chaque modèle contient des instructions destinées à l’agent, retirées de la note créée. Ajoutez-les depuis la galerie, puis adaptez-les à votre façon de travailler.',
    items: [
      { icon: 'context', title: 'Contexte du projet', text: 'Ce qu’est le projet, où sont les choses, ses conventions. La première note qu’un agent lit.' },
      { icon: 'plan', title: 'Plan d’implémentation', text: 'Exigences, état actuel et phases, que vous relisez avant la première ligne de code.' },
      { icon: 'research', title: 'Notes de recherche', text: 'Ce qui a été lu, ce qui est établi et ce qui reste incertain.' },
      { icon: 'handoff', title: 'Passation de session', text: 'Où en est le travail en fin de session, pour qui le reprend.' },
      { icon: 'task', title: 'Tâche pour un agent', text: 'Le brief que vous rédigez, et le compte rendu que l’agent y ajoute.' },
    ] satisfies { icon: FeatureIconName; title: string; text: string }[],
  },
  workflow: {
    title: 'Une tâche, du plan à la passation',
    text: 'La note est le lieu commun : vous y écrivez, l’agent aussi.',
    say: 'Vous demandez',
    steps: [
      {
        title: 'Demandez un plan',
        prompt: 'Crée une note à partir du modèle « Plan d’implémentation » pour ajouter une page de contact. Ne modifie rien d’autre pour l’instant.',
        text: 'L’agent cherche dans le carnet ce qui est déjà connu, puis écrit son plan dans une note.',
      },
      {
        title: 'Relisez et corrigez',
        prompt: 'J’ai annoté le plan. Relis la note et réponds à mes remarques.',
        text: 'La note arrive marquée comme non lue. Retirez une phase, précisez une exigence, écrivez vos remarques dans le texte.',
      },
      {
        title: 'Laissez-le travailler',
        prompt: 'Travaille à partir de cette note. Coche chaque étape finie.',
        text: 'La note clignote dans votre liste quand l’agent la lit ou l’écrit. Les étapes se cochent, le statut avance.',
      },
      {
        title: 'Passez la main',
        prompt: 'Écris une passation : ce qui est fait, ce qui reste, la prochaine étape.',
        text: 'Demain, ou dans un autre dépôt, un autre agent retrouve la passation et continue à partir de là.',
      },
    ],
  },
  copy: { label: 'Copier', done: 'Copié', failed: 'Sélectionné, à copier au clavier' },
  connect: {
    title: 'Connecté en une minute',
    text: 'Créez un jeton dans Réglages › IA et agents : l’app affiche la commande complète, prête à coller. Elle a cette forme : remplacez cpn_… par votre jeton.',
    choose: 'Agent à connecter',
    items: {
      claude_code: { title: 'Claude Code', where: 'Terminal', text: 'Une commande à lancer dans un terminal.' },
      codex: { title: 'Codex', where: 'Terminal', text: 'Codex lit le jeton dans une variable d’environnement : gardez la ligne export dans le profil de votre shell.' },
      json: { title: 'Autres clients MCP', where: 'Configuration JSON', text: 'Une entrée à ajouter à la configuration de votre agent, dont le format exact dépend de l’outil.' },
    },
    note: 'Le client doit parler MCP en HTTP (Streamable HTTP) et accepter un en-tête Authorization. Les clients qui exigent OAuth ne sont pas encore pris en charge.',
  },
  tools: {
    title: 'Ce qu’un agent peut faire',
    text: 'Le détail des outils MCP. Un jeton en lecture seule ne voit que la première colonne.',
    groups: [
      {
        title: 'Lire',
        access: 'Tous les jetons',
        items: [
          { name: 'search_notes', text: 'Chercher en plein texte, par carnet, étiquette ou statut' },
          { name: 'read_note', text: 'Lire une note entière, en Markdown' },
          { name: 'list_notebooks', text: 'Parcourir les carnets et leurs sous-carnets' },
          { name: 'list_tags', text: 'Connaître les étiquettes existantes' },
          { name: 'list_templates', text: 'Trouver vos modèles et leurs instructions' },
          { name: 'list_attachments', text: 'Lister les images d’une note' },
          { name: 'read_attachment', text: 'Voir une image' },
        ],
      },
      {
        title: 'Écrire',
        access: 'Jetons en lecture et écriture',
        items: [
          { name: 'create_note', text: 'Créer une note, vide ou depuis un modèle' },
          { name: 'update_note', text: 'Modifier le titre, le texte, les étiquettes ou le statut' },
          { name: 'append_to_note', text: 'Ajouter du texte à la fin d’une note' },
          { name: 'set_status', text: 'Faire avancer le statut' },
          { name: 'add_attachment', text: 'Joindre une image : capture, schéma, graphique' },
          { name: 'create_notebook', text: 'Créer un carnet' },
          { name: 'rename_notebook', text: 'Renommer un carnet' },
          { name: 'create_tag', text: 'Créer une étiquette' },
          { name: 'trash_note', text: 'Mettre une note à la corbeille, d’où vous pouvez la restaurer' },
        ],
      },
    ],
  },
  control: {
    eyebrow: 'Contrôle',
    title: 'Vous suivez vos agents, vous coupez quand vous voulez.',
    text: 'Chaque agent reçoit son propre jeton. Son nom signe ce qu’il lit et ce qu’il écrit, et le révoquer lui retire l’accès immédiatement.',
    bullets: [
      'Lecture seule pour un agent qui ne doit que consulter',
      'Les 20 dernières actions sur vos notes dans la barre latérale ; les recherches n’y figurent pas',
      'Notes écrites par un agent marquées comme non lues',
    ],
    mock: {
      tokens: 'Jetons',
      items: [
        { name: 'Claude Code', ability: 'Lecture et écriture' },
        { name: 'Relecteur', ability: 'Lecture seule' },
      ],
      revoke: 'Révoquer',
      activity: 'Agents IA',
      actions: ['Claude Code a lu Contexte du projet', 'Claude Code a écrit Plan : page de contact', 'Relecteur a lu Plan : page de contact'],
    },
  },
  safety: {
    title: 'Ce qui protège vos notes',
    items: [
      { title: 'Rien n’est supprimé pour de bon', text: 'Aucun outil ne supprime définitivement. Un agent met à la corbeille ; vous seul pouvez la vider.' },
      { title: 'Pas d’écrasement en silence', text: 'Si une note a changé depuis que l’agent l’a lue, sa modification du texte est refusée et il reçoit la version actuelle.' },
      { title: 'Un historique signé', text: 'Les 50 dernières versions de chaque note sont gardées, avec leur auteur : vous, ou le nom du jeton.' },
      { title: 'Des jetons hachés', text: 'Un jeton n’est affiché qu’une fois, à sa création. Nous n’en gardons qu’une empreinte.' },
    ],
    limitsTitle: 'À savoir avant de connecter un agent',
    limits: [
      'Un jeton ouvre toutes les notes de votre compte. La règle dirige l’agent vers un carnet, elle ne l’y enferme pas.',
      'Ce qu’un agent lit part chez le fournisseur de son modèle, selon ses conditions. Ne mettez ni mot de passe ni clé dans vos notes.',
      'Les notes ne sont pas chiffrées de bout en bout : le serveur doit pouvoir les lire pour répondre à vos agents.',
    ],
  },
  assistant: {
    eyebrow: 'Dans l’éditeur',
    title: 'Une retouche ? Demandez-la sur place.',
    text: 'Sélectionnez un passage, décrivez la modification : la proposition s’affiche en texte fantôme. Tab l’accepte, Échap l’ignore. L’assistant est désactivé tant que vous ne l’activez pas.',
    bullets: [
      'Votre propre clé : Anthropic, OpenAI, Mistral, Gemini, OpenRouter, Groq, DeepSeek ou xAI',
      'Ou un modèle sur votre machine, avec Ollama ou LM Studio',
      'La clé reste sur votre appareil et les demandes vont droit au fournisseur',
    ],
    mock: {
      title: 'Compte rendu',
      selected: 'on a vu le budget, faut valider avant vendredi et prévenir Léa',
      instruction: 'Convertir en liste',
      proposal: ['- Budget revu', '- À valider avant vendredi', '- Prévenir Léa'],
      accept: 'Tab',
      acceptLabel: 'accepter',
      discard: 'Échap',
      discardLabel: 'ignorer',
    },
  },
  scripts: {
    title: 'Et vos scripts, même sans réseau',
    text: 'L’app Mac peut ouvrir un petit serveur HTTP local, avec les mêmes actions que les outils MCP. Vos scripts lisent et écrivent les notes de l’ordinateur, hors ligne aussi ; tout se synchronise ensuite.',
    points: ['Désactivé par défaut, à activer dans les réglages', 'Accessible depuis votre Mac uniquement, jamais depuis le réseau', 'Protégé par son propre jeton'],
    file: 'Terminal',
    exampleTitle: 'Sauvegarde terminée',
    exampleTag: 'scripts',
  },
  faq: {
    title: 'Questions sur les agents',
    items: [
      {
        question: 'Est-ce que cela coûte quelque chose ?',
        answer: 'L’accès des agents est compris dans le service gratuit. Vous payez seulement votre agent ou votre fournisseur d’IA, s’il est payant.',
      },
      {
        question: 'Mes agents doivent-ils être en ligne ?',
        answer: 'Oui : le serveur MCP est en ligne, et vos appareils reçoivent les changements par la synchronisation. Sur Mac, le serveur local pour les scripts fonctionne sans réseau.',
      },
      {
        question: 'Que se passe-t-il si un agent modifie la note que j’ai ouverte ?',
        answer: 'Le texte se met à jour sous vos yeux, sans déplacer votre curseur ni perdre votre historique d’annulation. Si vous modifiez tous les deux le même passage, une copie de conflit garde les deux versions.',
      },
      {
        question: 'Puis-je utiliser plusieurs agents à la fois ?',
        answer: 'Oui. Créez un jeton par agent : vous distinguez ainsi qui a écrit quoi, et vous en révoquez un sans toucher aux autres.',
      },
      {
        question: 'Mes notes sont-elles envoyées à une IA sans que je le demande ?',
        answer: 'Non. Sans jeton, aucun agent n’accède à vos notes, et l’assistant de l’éditeur n’envoie rien tant que vous ne lui demandez rien.',
      },
    ],
  },
  cta: {
    title: 'Donnez un carnet à vos agents.',
    text: 'Créez un compte, un carnet et un jeton : votre agent fait le reste.',
  },
}

export type AgentsPageMessages = typeof fr

const en: AgentsPageMessages = {
  meta: {
    title: 'AI agents and MCP: the memory of your projects · {name}',
    description:
      'Give Claude Code, Codex and your other agents one shared notebook per project: plans, decisions, research and handoffs, read and written over MCP, under your control.',
  },
  hero: {
    eyebrow: 'AI agents · built-in MCP server',
    title: 'The shared memory of all your agents.',
    lead: 'An agent forgets everything between two sessions. Give it a notebook: it looks up what is already decided, writes its plan there and leaves a handoff. The next one picks up from it, in another repository or with another tool.',
    signUp: 'Create an account',
    connect: 'See how to connect an agent',
    mock: {
      first: 'Claude Code · ~/api',
      firstPrompt: 'Pick a pagination for the API',
      firstTool: 'create_note',
      firstDone: 'Decision written down',
      notebook: 'Notebook: My project',
      note: 'Paginate by cursor',
      noteText: 'No page numbers: the list changes while it is read.',
      tag: 'decision',
      by: 'by Claude Code',
      second: 'Codex · ~/site',
      secondPrompt: 'Show the list of orders',
      secondTool: 'search_notes',
      secondDone: 'Cursor pagination, as decided',
    },
  },
  context: {
    eyebrow: 'Project context',
    title: 'One notebook per project, not a lost plan per repository.',
    text: 'Files like ai-plan.md and todo.md stay in one repository and go stale unread. In a notebook, the context is in the same place for all your agents, and you read it like any other note, on your phone too.',
    bullets: [
      'One tag per kind of note: plan, decision, research, handoff',
      'A status that says where the work stands: active, on hold, completed',
      'Full-text search that the agent can narrow to the project notebook',
    ],
    mock: {
      notebook: 'My project',
      notes: [
        { title: 'Project context', tag: 'context', status: 'Active' },
        { title: 'Plan: contact page', tag: 'plan', status: 'Active' },
        { title: 'Paginate by cursor', tag: 'decision', status: 'Completed' },
        { title: 'Comparing job queues', tag: 'research', status: 'Completed' },
        { title: 'Handoff, December 18', tag: 'handoff', status: 'On hold' },
      ],
    },
  },
  rule: {
    title: 'One rule to paste, and your agents know where to look',
    text: 'Choose the project notebook in the settings: the app writes the rule, in English or in French. Paste it into the instructions file of the repository.',
    points: [
      'It gives the notebook’s id: rename the notebook and nothing breaks.',
      'It holds no token: you can commit it with the code.',
      'Several repositories of one project can share the same notebook.',
    ],
    file: 'CLAUDE.md or AGENTS.md',
    notebook: 'My project',
  },
  templates: {
    title: 'Templates written for agents',
    text: 'Each template holds instructions for the agent, removed from the note it creates. Add them from the gallery, then adapt them to the way you work.',
    items: [
      { icon: 'context', title: 'Project context', text: 'What the project is, where things are, its conventions. The first note an agent reads.' },
      { icon: 'plan', title: 'Implementation plan', text: 'Requirements, current state and phases, which you review before the first line of code.' },
      { icon: 'research', title: 'Research notes', text: 'What was read, what is established and what stays uncertain.' },
      { icon: 'handoff', title: 'Session handoff', text: 'Where the work stands at the end of a session, for whoever picks it up.' },
      { icon: 'task', title: 'Task for an agent', text: 'The brief you write, and the report the agent adds to it.' },
    ],
  },
  workflow: {
    title: 'One task, from plan to handoff',
    text: 'The note is common ground: you write in it, and so does the agent.',
    say: 'You ask',
    steps: [
      {
        title: 'Ask for a plan',
        prompt: 'Create a note from the “Implementation plan” template for adding a contact page. Change nothing else for now.',
        text: 'The agent searches the notebook for what is already known, then writes its plan in a note.',
      },
      {
        title: 'Review and correct',
        prompt: 'I annotated the plan. Read the note again and answer my remarks.',
        text: 'The note arrives marked as unread. Remove a phase, sharpen a requirement, write your remarks in the text.',
      },
      {
        title: 'Let it work',
        prompt: 'Work from this note. Check off each step once it is done.',
        text: 'The note blinks in your list when the agent reads or writes it. Steps get checked, the status moves on.',
      },
      {
        title: 'Hand it over',
        prompt: 'Write a handoff: what is done, what is left, the next step.',
        text: 'Tomorrow, or in another repository, another agent finds the handoff and carries on from there.',
      },
    ],
  },
  copy: { label: 'Copy', done: 'Copied', failed: 'Selected, copy with the keyboard' },
  connect: {
    title: 'Connected in a minute',
    text: 'Create a token in Settings › AI and agents: the app shows the full command, ready to paste. It looks like this: replace cpn_… with your token.',
    choose: 'Agent to connect',
    items: {
      claude_code: { title: 'Claude Code', where: 'Terminal', text: 'One command to run in a terminal.' },
      codex: { title: 'Codex', where: 'Terminal', text: 'Codex reads the token from an environment variable: keep the export line in your shell profile.' },
      json: { title: 'Other MCP clients', where: 'JSON configuration', text: 'An entry to add to your agent’s configuration; the exact format depends on the tool.' },
    },
    note: 'The client must speak MCP over HTTP (Streamable HTTP) and accept an Authorization header. Clients that require OAuth are not supported yet.',
  },
  tools: {
    title: 'What an agent can do',
    text: 'The MCP tools in detail. A read-only token sees the first column only.',
    groups: [
      {
        title: 'Read',
        access: 'Every token',
        items: [
          { name: 'search_notes', text: 'Full-text search, by notebook, tag or status' },
          { name: 'read_note', text: 'Read a whole note, in Markdown' },
          { name: 'list_notebooks', text: 'Browse notebooks and nested ones' },
          { name: 'list_tags', text: 'Know the existing tags' },
          { name: 'list_templates', text: 'Find your templates and their instructions' },
          { name: 'list_attachments', text: 'List the images of a note' },
          { name: 'read_attachment', text: 'See an image' },
        ],
      },
      {
        title: 'Write',
        access: 'Read and write tokens',
        items: [
          { name: 'create_note', text: 'Create a note, empty or from a template' },
          { name: 'update_note', text: 'Change the title, text, tags or status' },
          { name: 'append_to_note', text: 'Add text at the end of a note' },
          { name: 'set_status', text: 'Move the status on' },
          { name: 'add_attachment', text: 'Attach an image: screenshot, diagram, chart' },
          { name: 'create_notebook', text: 'Create a notebook' },
          { name: 'rename_notebook', text: 'Rename a notebook' },
          { name: 'create_tag', text: 'Create a tag' },
          { name: 'trash_note', text: 'Move a note to the trash, where you can restore it' },
        ],
      },
    ],
  },
  control: {
    eyebrow: 'Control',
    title: 'You follow your agents, and cut access when you like.',
    text: 'Each agent gets its own token. Its name signs what it reads and what it writes, and revoking it removes access immediately.',
    bullets: [
      'Read-only for an agent that should only look things up',
      'The last 20 actions on your notes in the sidebar; searches are not listed',
      'Notes written by an agent marked as unread',
    ],
    mock: {
      tokens: 'Tokens',
      items: [
        { name: 'Claude Code', ability: 'Read and write' },
        { name: 'Reviewer', ability: 'Read only' },
      ],
      revoke: 'Revoke',
      activity: 'AI agents',
      actions: ['Claude Code read Project context', 'Claude Code wrote Plan: contact page', 'Reviewer read Plan: contact page'],
    },
  },
  safety: {
    title: 'What protects your notes',
    items: [
      { title: 'Nothing is deleted for good', text: 'No tool deletes permanently. An agent moves notes to the trash; only you can empty it.' },
      { title: 'No silent overwrite', text: 'If a note changed since the agent read it, its edit of the text is refused and it gets the current version back.' },
      { title: 'A signed history', text: 'The last 50 versions of each note are kept with their author: you, or the name of the token.' },
      { title: 'Hashed tokens', text: 'A token is shown once, when it is created. We only keep a hash of it.' },
    ],
    limitsTitle: 'Before you connect an agent',
    limits: [
      'A token opens every note of your account. The rule points the agent to a notebook; it does not lock it in.',
      'What an agent reads goes to the provider of its model, under their terms. Keep passwords and keys out of your notes.',
      'Notes are not end-to-end encrypted: the server has to read them to answer your agents.',
    ],
  },
  assistant: {
    eyebrow: 'In the editor',
    title: 'A small edit? Ask for it on the spot.',
    text: 'Select a passage, describe the change: the proposal shows as ghost text. Tab accepts it, Esc dismisses it. The assistant stays off until you turn it on.',
    bullets: [
      'Your own key: Anthropic, OpenAI, Mistral, Gemini, OpenRouter, Groq, DeepSeek or xAI',
      'Or a model on your machine, with Ollama or LM Studio',
      'The key stays on your device and requests go straight to the provider',
    ],
    mock: {
      title: 'Meeting report',
      selected: 'we went over the budget, needs approval by Friday and tell Léa',
      instruction: 'Convert to a list',
      proposal: ['- Budget reviewed', '- To approve by Friday', '- Tell Léa'],
      accept: 'Tab',
      acceptLabel: 'accept',
      discard: 'Esc',
      discardLabel: 'dismiss',
    },
  },
  scripts: {
    title: 'And your scripts, even offline',
    text: 'The Mac app can open a small local HTTP server, with the same actions as the MCP tools. Your scripts read and write the notes on the computer, offline too; everything syncs afterwards.',
    points: ['Off by default, turned on in the settings', 'Reachable from your Mac only, never from the network', 'Protected by its own token'],
    file: 'Terminal',
    exampleTitle: 'Backup finished',
    exampleTag: 'scripts',
  },
  faq: {
    title: 'Questions about agents',
    items: [
      {
        question: 'Does it cost anything?',
        answer: 'Agent access is part of the free service. You only pay for your agent or your AI provider, if it charges you.',
      },
      {
        question: 'Do my agents need to be online?',
        answer: 'Yes: the MCP server is online, and your devices receive the changes through sync. On the Mac, the local server for scripts works without a network.',
      },
      {
        question: 'What if an agent edits the note I have open?',
        answer: 'The text updates in front of you, without moving your cursor or losing your undo history. If you both edit the same passage, a conflict copy keeps both versions.',
      },
      {
        question: 'Can I use several agents at once?',
        answer: 'Yes. Create one token per agent: you can tell who wrote what, and revoke one without touching the others.',
      },
      {
        question: 'Are my notes sent to an AI without my asking?',
        answer: 'No. Without a token, no agent can reach your notes, and the editor’s assistant sends nothing until you ask it something.',
      },
    ],
  },
  cta: {
    title: 'Give your agents a notebook.',
    text: 'Create an account, a notebook and a token: your agent does the rest.',
  },
}

export const agentsPageMessages: Record<Locale, AgentsPageMessages> = { fr: frenchSpacing(fr), en }
