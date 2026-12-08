import { EditorSelection, EditorState, type Extension, type StateCommand } from '@codemirror/state'

/**
 * Test helper: a document where `|` marks the cursor and `[`…`]` a
 * selection, a command run on it, and the result written back the same way.
 */
export function stateOf(marked: string, extensions: Extension = []): EditorState {
  const anchor = marked.indexOf('[')
  if (anchor >= 0) {
    const head = marked.indexOf(']') - 1
    const doc = marked.replace('[', '').replace(']', '')
    return EditorState.create({ doc, selection: EditorSelection.single(anchor, head), extensions })
  }
  const cursor = Math.max(marked.indexOf('|'), 0)
  return EditorState.create({ doc: marked.replace('|', ''), selection: { anchor: cursor }, extensions })
}

export function show(state: EditorState): string {
  const { from, to } = state.selection.main
  const doc = state.doc.toString()
  if (from === to) return `${doc.slice(0, from)}|${doc.slice(from)}`
  return `${doc.slice(0, from)}[${doc.slice(from, to)}]${doc.slice(to)}`
}

export function run(command: StateCommand, marked: string, extensions: Extension = []): string {
  let state = stateOf(marked, extensions)
  command({ state, dispatch: (transaction) => (state = transaction.state) })
  return show(state)
}
