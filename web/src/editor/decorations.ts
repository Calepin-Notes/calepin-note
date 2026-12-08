import { syntaxTree } from '@codemirror/language'
import type { EditorState, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import type { SyntaxNodeRef } from '@lezer/common'
import { editorLabelsFacet, wrapModeFacet } from './facets'
import { codeCopyWidget } from './code_copy'

/**
 * Visual hints in the editor (SPEC §8.2): colored GitHub alerts, checked
 * tasks struck through, a copy button on code blocks, and lines that must
 * not wrap according to the wrap mode.
 */
const alertLine = /^\s*>\s*\[!(note|tip|important|warning|caution)\]/i
const doneTask = Decoration.mark({ class: 'cm-task-done' })
const noWrap = Decoration.line({ class: 'cm-nowrap' })

function linesOf(state: EditorState, from: number, to: number): number[] {
  const first = state.doc.lineAt(from)
  const last = state.doc.lineAt(to)
  return Array.from({ length: last.number - first.number + 1 }, (_, offset) => state.doc.line(first.number + offset).from)
}

function alertDecorations(state: EditorState, node: SyntaxNodeRef): Range<Decoration>[] {
  const type = alertLine.exec(state.doc.lineAt(node.from).text)?.[1]?.toLowerCase()
  if (!type) return []
  const line = Decoration.line({ class: `cm-alert cm-alert-${type}` })
  return linesOf(state, node.from, node.to).map((from) => line.range(from))
}

function taskDecorations(state: EditorState, node: SyntaxNodeRef): Range<Decoration>[] {
  const marker = node.node.getChild('TaskMarker')
  if (!marker || !/x/i.test(state.sliceDoc(marker.from, marker.to)) || marker.to >= node.to) return []
  return [doneTask.range(marker.to, node.to)]
}

function containsCursor(state: EditorState, node: SyntaxNodeRef): boolean {
  const head = state.selection.main.head
  return head >= node.from && head <= node.to
}

function noWrapDecorations(state: EditorState, node: SyntaxNodeRef): Range<Decoration>[] {
  const mode = state.facet(wrapModeFacet)
  const applies = mode === 'prose' || (mode === 'smart' && containsCursor(state, node))
  return applies ? linesOf(state, node.from, node.to).map((from) => noWrap.range(from)) : []
}

function fenceDecorations(state: EditorState, node: SyntaxNodeRef): Range<Decoration>[] {
  const firstLine = state.doc.lineAt(node.from)
  const lastLine = state.doc.lineAt(node.to)
  const code = firstLine.number < lastLine.number ? state.sliceDoc(firstLine.to + 1, lastLine.from).replace(/\n$/, '') : ''
  return [codeCopyWidget(code, state.facet(editorLabelsFacet)).range(firstLine.to), ...noWrapDecorations(state, node)]
}

const byNode: Record<string, (state: EditorState, node: SyntaxNodeRef) => Range<Decoration>[]> = {
  Blockquote: alertDecorations,
  Task: taskDecorations,
  Table: noWrapDecorations,
  FencedCode: fenceDecorations,
}

/** Decorations of the given ranges of the document (exported for tests). */
export function markdownDecorations(state: EditorState, ranges: readonly { from: number; to: number }[]): DecorationSet {
  const found: Range<Decoration>[] = []
  for (const { from, to } of ranges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        const decorate = byNode[node.name]
        if (decorate) found.push(...decorate(state, node))
      },
    })
  }
  return Decoration.set(found, true)
}

export const markdownDecorationsPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet

    constructor(view: EditorView) {
      this.decorations = markdownDecorations(view.state, view.visibleRanges)
    }

    update(update: ViewUpdate): void {
      const treeChanged = syntaxTree(update.startState) !== syntaxTree(update.state)
      const labelsChanged = update.startState.facet(editorLabelsFacet) !== update.state.facet(editorLabelsFacet)
      if (update.docChanged || update.selectionSet || update.viewportChanged || treeChanged || labelsChanged) {
        this.decorations = markdownDecorations(update.state, update.view.visibleRanges)
      }
    }
  },
  { decorations: (plugin) => plugin.decorations }
)
