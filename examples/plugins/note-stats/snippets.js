// @ts-check

/**
 * @typedef {object} Snippet
 * @property {string} id
 * @property {string} label
 * @property {string} text inserted at the cursor
 */

/**
 * The snippets offered at `now`, labelled in the app's language.
 *
 * @param {import('./texts.js').Texts} t
 * @param {string} locale
 * @param {Date} now
 * @returns {Snippet[]}
 */
export function snippets(t, locale, now) {
  const date = now.toLocaleDateString(locale, { dateStyle: 'long' })
  const time = now.toLocaleTimeString(locale, { timeStyle: 'short' })
  return [
    { id: 'date', label: `${t.today} · ${date}`, text: date },
    { id: 'time', label: `${t.time} · ${time}`, text: time },
    // Blank lines around it: right under a line of text, `---` makes that line a heading.
    { id: 'separator', label: t.separator, text: '\n\n---\n\n' },
    { id: 'task', label: t.task, text: '- [ ] ' },
  ]
}

/**
 * Puts `text` in place of the editor's selection, the cursor after it.
 *
 * @param {import('@codemirror/view').EditorView} view
 * @param {string} text
 */
export function insertSnippet(view, text) {
  view.dispatch(view.state.replaceSelection(text), { userEvent: 'input' })
  view.focus()
}
