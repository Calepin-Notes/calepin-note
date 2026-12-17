// @ts-check
import { insertSnippet, snippets } from './snippets.js'
import { noteStats } from './stats.js'
import { texts } from './texts.js'

/**
 * Statistiques: a header button and a menu action give a note's words and
 * reading time, a command the same for the text being edited; the palette
 * and a sidebar section insert snippets (date, time…) at the cursor.
 *
 * @type {import('../calepin-plugin').ActivatePlugin}
 */
export default function activate(api) {
  const locale = api.locale()
  const t = texts(locale)
  /** @param {string} body */
  const describe = (body) => t.summary(noteStats(body, locale), locale)

  api.ui.addHeaderButton({
    id: 'stats',
    label: t.button,
    icon: 'hash',
    run: (note) => api.ui.notify(describe(note.body)),
  })
  api.ui.addNoteAction({
    id: 'copy',
    label: t.copy,
    // A refused copy rejects: the app then says the action could not finish.
    run: async (note) => {
      await navigator.clipboard.writeText(describe(note.body))
      api.ui.notify(t.copied)
    },
  })
  api.commands.register({
    id: 'show',
    label: t.show,
    enabled: () => api.editor.view() !== null,
    run: () => {
      const view = api.editor.view()
      if (view) api.ui.notify(describe(view.state.doc.toString()))
    },
  })

  const items = () => snippets(t, locale, new Date()).map(({ id, label }) => ({ id, label }))
  /** @param {string} itemId */
  const choose = (itemId) => {
    const snippet = snippets(t, locale, new Date()).find(({ id }) => id === itemId)
    if (!snippet) return
    const view = api.editor.view()
    if (view) insertSnippet(view, snippet.text)
    else api.ui.notify(t.openNote)
  }
  api.palette.registerSource({
    id: 'snippets',
    name: t.snippets,
    items,
    choose,
  })
  api.ui.addSidebarSection({
    id: 'snippets',
    title: t.snippets,
    items,
    choose,
  })
}
