// @ts-check

/**
 * @typedef {object} Texts
 * @property {string} button
 * @property {string} copy
 * @property {string} show
 * @property {string} copied
 * @property {string} snippets
 * @property {string} today
 * @property {string} time
 * @property {string} separator
 * @property {string} task
 * @property {string} openNote
 * @property {(stats: import('./stats.js').NoteStats, locale: string) => string} summary
 */

/** @type {Texts} */
const fr = {
  button: 'Statistiques de la note',
  copy: 'Copier les statistiques',
  show: 'Statistiques du texte en cours',
  copied: 'Statistiques copiées.',
  snippets: 'Extraits',
  today: 'Date du jour',
  time: 'Heure',
  separator: 'Séparateur',
  task: 'Case à cocher',
  openNote: "Ouvrez une note d'abord.",
  summary: ({ words, characters, minutes }, locale) =>
    `${words.toLocaleString(locale)} ${words > 1 ? 'mots' : 'mot'} · ` +
    `${characters.toLocaleString(locale)} ${characters > 1 ? 'caractères' : 'caractère'} · ` +
    `${minutes} min de lecture`,
}

/** @type {Texts} */
const en = {
  button: 'Note statistics',
  copy: 'Copy the statistics',
  show: 'Statistics of the text being edited',
  copied: 'Statistics copied.',
  snippets: 'Snippets',
  today: "Today's date",
  time: 'Time',
  separator: 'Separator',
  task: 'Task box',
  openNote: 'Open a note first.',
  summary: ({ words, characters, minutes }, locale) =>
    `${words.toLocaleString(locale)} ${words === 1 ? 'word' : 'words'} · ` +
    `${characters.toLocaleString(locale)} ${characters === 1 ? 'character' : 'characters'} · ` +
    `${minutes} min read`,
}

/**
 * The plugin's texts in the app's language: French, else English.
 *
 * @param {string} locale
 * @returns {Texts}
 */
export function texts(locale) {
  return locale.startsWith('fr') ? fr : en
}
