import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { startCompletion } from '@codemirror/autocomplete'
import { languages } from '@codemirror/language-data'
import type { StateCommand } from '@codemirror/state'
import type { Command, EditorView } from '@codemirror/view'
import { searchEmoji, type EmojiEntry } from '@/helpers/emoji'
import { alertTypes } from '@/markdown/env'
import { addImages, imageInserterFacet, pickImages } from './attachments'
import { editorLabelsFacet } from './facets'
import { insertAlert, insertSnippet, setLineKind } from './formatting'

/**
 * Suggestions while typing (SPEC §8.2): slash commands on an empty line,
 * emoji after « : » and two characters, the language after three
 * backticks, and the GitHub alert types after « > [! ».
 */

function runCommand(command: StateCommand) {
  return (view: EditorView, _completion: Completion, from: number, to: number) => {
    view.dispatch({ changes: { from, to }, selection: { anchor: from } })
    command(view)
  }
}

interface SlashItem {
  key: string
  command: StateCommand | 'note-link' | 'image'
}

const slashItems: SlashItem[] = [
  { key: 'h1', command: setLineKind('h1') },
  { key: 'h2', command: setLineKind('h2') },
  { key: 'h3', command: setLineKind('h3') },
  { key: 'bullet', command: setLineKind('bullet') },
  { key: 'ordered', command: setLineKind('ordered') },
  { key: 'task', command: setLineKind('task') },
  { key: 'code', command: insertSnippet('```\n\n```', 3) },
  { key: 'quote', command: setLineKind('quote') },
  { key: 'divider', command: insertSnippet('---\n') },
  { key: 'image', command: 'image' },
  ...alertTypes.map((type) => ({ key: `alert-${type}`, command: insertAlert(type) })),
  { key: 'note-link', command: 'note-link' },
]

const emptyImage = insertSnippet('![]()', 2)

/**
 * `/image`: the file picker, then the chosen images are stored as
 * attachments and referenced; without attachment support (no inserter) it
 * leaves an empty `![]()` to fill in.
 */
function applyImage(view: EditorView, _completion: Completion, from: number, to: number): void {
  view.dispatch({ changes: { from, to }, selection: { anchor: from } })
  if (!view.state.facet(imageInserterFacet)) return void emptyImage(view)
  void pickImages().then((files) => addImages(view, files).then(() => view.focus()))
}

function slashApply(item: SlashItem) {
  if (item.command === 'image') return applyImage
  if (item.command !== 'note-link') return runCommand(item.command)
  return (view: EditorView, _completion: Completion, from: number, to: number) => {
    view.dispatch({ changes: { from, to, insert: '[[' }, selection: { anchor: from + 2 } })
    startCompletion(view)
  }
}

export function slashCompletions(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos)
  const before = context.state.sliceDoc(line.from, context.pos)
  const labels = context.state.facet(editorLabelsFacet)
  if (!labels || !/^\s*\/[\p{L}\d-]*$/u.test(before)) return null
  return {
    from: line.from + before.indexOf('/'),
    options: slashItems.map((item) => ({
      label: `/${labels.slash[item.key] ?? item.key}`,
      apply: slashApply(item),
    })),
  }
}

/**
 * Opens the slash menu at the cursor without a keyboard « / » (the edit bar
 * above a phone's keyboard): types « / », on a new line unless the cursor
 * starts an empty one, then shows the suggestions. With a selection, the
 * slash goes at its head (where the cursor is) and the selected text stays.
 */
export const openSlashMenu: Command = (view) => {
  const { state } = view
  const { head } = state.selection.main
  const before = state.sliceDoc(state.doc.lineAt(head).from, head)
  const insert = /^\s*$/.test(before) ? '/' : '\n/'
  view.dispatch(
    state.update({
      changes: { from: head, insert },
      selection: { anchor: head + insert.length },
      userEvent: 'input.type',
    })
  )
  startCompletion(view)
  return true
}

let emojiEntries: Promise<EmojiEntry[]> | null = null

function loadEmoji(): Promise<EmojiEntry[]> {
  emojiEntries ??= import('gemoji').then(({ gemoji }) => gemoji)
  return emojiEntries
}

export async function emojiCompletions(context: CompletionContext): Promise<CompletionResult | null> {
  const match = context.matchBefore(/(?:^|[\s(]):[\w+-]{2,}$/)
  if (!match) return null
  const from = match.from + match.text.indexOf(':')
  const matches = searchEmoji(await loadEmoji(), match.text.slice(match.text.indexOf(':') + 1))
  return {
    from,
    filter: false,
    options: matches.map(({ emoji, name }) => ({
      label: `:${name}:`,
      displayLabel: `${emoji}  :${name}:`,
      apply: emoji,
    })),
  }
}

const languageNames = [
  ...new Set(
    languages.flatMap((language) => [language.name, ...language.alias].map((name) => name.toLowerCase()))
  ),
].filter((name) => /^[\w+#-]+$/.test(name))

export function languageCompletions(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos)
  const before = context.state.sliceDoc(line.from, context.pos)
  const match = /^\s*(?:`{3,}|~{3,})([\w+#-]+)$/.exec(before)
  if (!match?.[1]) return null
  return {
    from: context.pos - match[1].length,
    options: [{ label: 'mermaid' }, ...languageNames.map((label) => ({ label }))],
  }
}

export function alertCompletions(context: CompletionContext): CompletionResult | null {
  const match = context.matchBefore(/^\s*>\s*\[!\w*$/)
  const labels = context.state.facet(editorLabelsFacet)
  if (!match || !labels) return null
  return {
    from: match.from + match.text.indexOf('[!'),
    options: alertTypes.map((type) => ({
      label: `[!${type.toUpperCase()}]`,
      detail: labels.alerts[type],
      apply: (view: EditorView, _completion: Completion, from: number, to: number) => {
        const end = view.state.sliceDoc(to, to + 1) === ']' ? to + 1 : to
        const insert = `[!${type.toUpperCase()}]`
        view.dispatch({ changes: { from, to: end, insert }, selection: { anchor: from + insert.length } })
      },
    })),
  }
}
