// @ts-check
import { highlightPattern } from './markdown.js'

const marks = '=='

/**
 * Colours every `==text==` of the editor (class `cm-plugin-highlight`,
 * styled by the plugin's styles.css). Built with the app's own CodeMirror.
 *
 * @param {import('../calepin-plugin').PluginCodeMirror} cm
 */
export function highlightDecorations(cm) {
  const { Decoration, MatchDecorator, ViewPlugin } = cm.view
  const decorator = new MatchDecorator({
    regexp: new RegExp(highlightPattern.source, 'g'),
    decoration: Decoration.mark({ class: 'cm-plugin-highlight' }),
  })
  return ViewPlugin.fromClass(
    class {
      /** @param {import('@codemirror/view').EditorView} view */
      constructor(view) {
        this.decorations = decorator.createDeco(view)
      }
      /** @param {import('@codemirror/view').ViewUpdate} update */
      update(update) {
        this.decorations = decorator.updateDeco(update, this.decorations)
      }
    },
    { decorations: (plugin) => plugin.decorations }
  )
}

/**
 * Highlights each selection, or takes the highlight off one already between
 * `==` marks. An empty selection gets `====` with the cursor in the middle.
 *
 * @param {import('@codemirror/view').EditorView} view
 * @param {import('../calepin-plugin').PluginCodeMirror} cm
 */
export function wrapSelection(view, cm) {
  const { EditorSelection } = cm.state
  const doc = view.state.doc
  view.dispatch(
    view.state.changeByRange((range) => {
      const { from, to } = range
      const before = doc.sliceString(Math.max(0, from - marks.length), from)
      const after = doc.sliceString(to, to + marks.length)
      if (before === marks && after === marks) {
        return {
          changes: [
            { from: from - marks.length, to: from },
            { from: to, to: to + marks.length },
          ],
          range: EditorSelection.range(from - marks.length, to - marks.length),
        }
      }
      const text = doc.sliceString(from, to)
      if (text.length >= 2 * marks.length && text.startsWith(marks) && text.endsWith(marks)) {
        return {
          changes: {
            from,
            to,
            insert: text.slice(marks.length, -marks.length),
          },
          range: EditorSelection.range(from, to - 2 * marks.length),
        }
      }
      return {
        changes: [
          { from, insert: marks },
          { from: to, insert: marks },
        ],
        range: EditorSelection.range(from + marks.length, to + marks.length),
      }
    }),
    { userEvent: 'input' }
  )
  view.focus()
}
