import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state'
import { EditorView } from '@codemirror/view'

/**
 * Pasting a URL over a selection turns the selection into a link
 * (SPEC §8.2). Any other paste is left to CodeMirror.
 */
const urlPattern = /^(?:https?:\/\/|mailto:)\S+$/i

export function linkPasteSpec(state: EditorState, pasted: string): TransactionSpec | null {
  const url = pasted.trim()
  const hasSelection = state.selection.ranges.some((range) => !range.empty)
  if (!urlPattern.test(url) || !hasSelection) return null
  return state.changeByRange((range) => {
    if (range.empty) return { changes: { from: range.from, insert: url }, range: EditorSelection.cursor(range.from + url.length) }
    const insert = `[${state.sliceDoc(range.from, range.to)}](${url})`
    return { changes: { from: range.from, to: range.to, insert }, range: EditorSelection.cursor(range.from + insert.length) }
  })
}

export const linkPaste = EditorView.domEventHandlers({
  paste(event, view) {
    const spec = linkPasteSpec(view.state, event.clipboardData?.getData('text/plain') ?? '')
    if (!spec) return false
    event.preventDefault()
    view.dispatch(view.state.update(spec, { userEvent: 'input.paste', scrollIntoView: true }))
    return true
  },
})
