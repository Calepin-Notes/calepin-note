import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { parseGithubPermalink } from '@calepin/shared'
import { opensLinkDestination, pastedUrlOf, standsAloneOnLine } from '@/helpers/url_paste'

/** Where a pasted web address may be written as a link (SPEC §8.2). */
const literalBlocks = new Set(['FencedCode', 'CodeBlock', 'HTMLBlock', 'CommentBlock', 'LinkReference'])
const literalInlines = new Set(['InlineCode', 'Link', 'Image', 'Autolink', 'URL', 'HTMLTag', 'Comment'])

/** Walks up the syntax tree from the node at the cursor (a parent chain, hence the loop). */
function hasLiteralAncestor(start: SyntaxNode, pos: number): boolean {
  for (let node: SyntaxNode | null = start; node; node = node.parent) {
    if (literalBlocks.has(node.name)) return true
    if (literalInlines.has(node.name) && node.from < pos && pos < node.to) return true
  }
  return false
}

/** Inside code, HTML or an existing link or image: an address pasted there is not a new link. */
export function isLiteralContext(state: EditorState, pos: number): boolean {
  const tree = ensureSyntaxTree(state, pos, 100) ?? syntaxTree(state)
  const sides: readonly (-1 | 1)[] = [-1, 1]
  return sides.some((side) => hasLiteralAncestor(tree.resolveInner(pos, side), pos))
}

/**
 * The address to write as a link when `pasted` is one web address and the
 * cursor stands in ordinary text; `null` when the paste is left alone.
 */
export function urlPasteTarget(state: EditorState, pasted: string): string | null {
  const url = pastedUrlOf(pasted)
  const { main, ranges } = state.selection
  const hasCursor = ranges.length === 1 && main.empty && !state.readOnly
  if (!url || !hasCursor) return null
  const line = state.doc.lineAt(main.head)
  if (opensLinkDestination(line.text.slice(0, main.head - line.from))) return null
  // Alone on its line, a GitHub permalink is shown as a code snippet: it stays as pasted.
  if (parseGithubPermalink(url) && standsAloneOnLine(line.text)) return null
  return isLiteralContext(state, main.head) ? null : url
}
