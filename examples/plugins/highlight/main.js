// @ts-check
import { highlightDecorations, wrapSelection } from './editor.js'
import { highlightRule } from './markdown.js'

/**
 * Surligneur: `==text==` becomes `<mark>text</mark>` in the preview, the
 * presentation and the HTML export, is coloured in the editor, and
 * Cmd/Ctrl+Shift+H highlights the selection.
 *
 * @type {import('../calepin-plugin').ActivatePlugin}
 */
export default function activate(api) {
  const french = api.locale().startsWith('fr')

  api.markdown.registerRule(highlightRule)
  api.editor.registerExtension(highlightDecorations(api.codemirror))
  api.commands.register({
    id: 'wrap',
    label: french ? 'Surligner la sélection' : 'Highlight the selection',
    bindings: ['mod+shift+h'],
    enabled: () => api.editor.view() !== null,
    run: () => {
      const view = api.editor.view()
      if (view) wrapSelection(view, api.codemirror)
    },
  })
}
