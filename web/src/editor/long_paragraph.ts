import type { Input, PartialParse, SyntaxNode, Tree } from '@lezer/common'
import { Parser, TreeFragment } from '@lezer/common'
import type { BlockContext, LeafBlock, Line, MarkdownConfig } from '@lezer/markdown'

/**
 * Typing in one very long paragraph (issue #52). A block is the Markdown
 * parser's unit of incremental work: without a blank line, thousands of
 * lines are read again at every key press. Here such a paragraph is cut
 * into several `Paragraph` nodes, in the editor's syntax tree only (the
 * text and the preview are untouched), and those the edit leaves alone are
 * reused.
 *
 * Where to cut depends on the text alone, not on the edits that led to it:
 * the tree is the same whether the note was just opened or typed in, and
 * after an inserted line the cuts soon fall on the same lines as before.
 */

/** A paragraph is never cut before this many characters: ordinary ones stay whole. */
const minLength = 2000
/** From this length on, any suitable line will do. */
const maxLength = 16_000
/** Below `maxLength`, one suitable line in this many is a cut. */
const cutInterval = 32
/** Characters of a line that decide whether it is a cut. */
const hashedLength = 64
/** From `maxLength` on, only these lines before a cut are searched for what goes on after it… */
const spanLines = 3
/** …and from this length on none is: a part never grows without limit. */
const anyLineLength = 2 * maxLength

/** What could open another block than a paragraph at the start of a line. */
const otherBlockStart =
  /^(?:#{1,6}(?:\s|$)|=+\s*$|[><]|~~~|```|[-+*](?:\s|$)|(?:[-*_]\s*){3,}$|-+\s*$|\d{1,9}[.)](?:\s|$)|\[(?:\\.|[^\]\\])*(?:\]:|$))/
const linkDefinition = /^\[(?:\\.|[^\]\\])*\]:/
const tableDelimiters = /^[ \t>]*[|:-][ \t|:-]*$/
const blankLine = /\n[ \t>]*\n/

/** Whether a line's own text picks it as a cut (FNV-1a hash). */
function isCutLine(text: string): boolean {
  let hash = 0x811c9dc5
  for (let index = 0; index < Math.min(text.length, hashedLength); index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193)
  }
  return (hash >>> 0) % cutInterval === 0
}

/**
 * The line carries on the paragraph in the same blocks. Only quotes are
 * looked into: a list item goes on without its indentation, which the
 * parser does not tell, so a paragraph in a list is left whole.
 */
function continuesSameBlocks(cx: BlockContext, line: Line): boolean {
  const quotes = cx.depth - 1
  const onlyQuotes = Array.from({ length: quotes }, (_, index) => cx.parentType(index + 1).name)
  return line.markers.length === quotes && onlyQuotes.every((name) => name === 'Blockquote')
}

/**
 * Emphasis, code or a link opened in the lines above ends in this line or
 * the next one. Read from the start of the part, as backticks and stars
 * pair from there; past `maxLength`, where every line may be tried, only
 * from the last lines.
 */
function splitsInline(cx: BlockContext, text: string, content: string): boolean {
  if (content.length >= anyLineLength) return false
  const whole = content.length < maxLength
  let start = whole ? -1 : content.length
  for (let count = 0; count < spanLines && start > 0; count += 1) start = content.lastIndexOf('\n', start - 1)
  const above = content.slice(start + 1)
  const lineStart = above.length + 1
  return (
    cx.parser
      .parseInline(`${above}\n${text}\n${cx.peekLine()}`, 0)
      // A hard break ends right at the line's start: kept too, unless the part gets too long.
      .some(({ from, to }) => from < lineStart && (whole ? to >= lineStart : to > lineStart))
  )
}

interface LeafStart {
  /** A table or a link definition, never cut. */
  other: boolean
  /** A pipe in the first line: the parser then sees no table start further down. */
  pipe: boolean
}

/** Read once per block: its text grows with each line. */
const leafStarts = new WeakMap<LeafBlock, LeafStart>()

function leafStart(leaf: LeafBlock): LeafStart {
  const known = leafStarts.get(leaf)
  if (known) return known
  const [first = '', second = ''] = leaf.content.split('\n', 2)
  const pipe = first.includes('|')
  const start = { other: (pipe && tableDelimiters.test(second)) || linkDefinition.test(leaf.content), pipe }
  leafStarts.set(leaf, start)
  return start
}

function cutsBefore(cx: BlockContext, line: Line, leaf: LeafBlock): boolean {
  const { length } = leaf.content
  if (length < minLength) return false
  // Cheapest checks first: this runs for every line of a long paragraph.
  const text = line.text.slice(line.pos)
  if (length < maxLength && !isCutLine(text)) return false
  if (otherBlockStart.test(text) || !continuesSameBlocks(cx, line)) return false
  const { other, pipe } = leafStart(leaf)
  const hasPipe = text.includes('|')
  // The next part finds the tables this one would, and does not start one itself.
  if (other || (length < maxLength && hasPipe !== pipe)) return false
  if (hasPipe && tableDelimiters.test(cx.peekLine())) return false
  return !splitsInline(cx, text, leaf.content)
}

/** Ends a long paragraph at the lines where it is cut; the next line starts another one. */
export const longParagraphCuts: MarkdownConfig = {
  parseBlock: [{ name: 'LongParagraphCut', endLeaf: cutsBefore }],
}

function lineBreaks(text: string): number {
  return text.split('\n').length - 1
}

function previousBlock(node: SyntaxNode): SyntaxNode | null {
  let previous = node.prevSibling
  while (previous?.name === 'QuoteMark') previous = previous.prevSibling
  return previous
}

/** The paragraph that ends at `pos` or holds it, inside quotes or lists too. */
function paragraphBefore(tree: Tree, pos: number): SyntaxNode | null {
  let node: SyntaxNode | null = tree.topNode
  while (node && node.name !== 'Paragraph') {
    const child: SyntaxNode | null =
      node.type.isTop || node.type.is('BlockContext') ? node.childBefore(pos) : null
    node = child?.name === 'QuoteMark' ? previousBlock(child) : child
  }
  return node
}

/**
 * Before an edit, the parser reuses blocks only up to the last blank line.
 * A cut is as safe a place once the two lines after it, on which it
 * depends, are complete: the fragment then ends there.
 */
function endAtLastCut(fragment: TreeFragment, input: Input): TreeFragment {
  if (!fragment.openEnd) return fragment
  const { from, to, tree, offset } = fragment
  let next = paragraphBefore(tree, to + offset)
  while (next && next.from - offset > from) {
    const text = input.read(next.from - offset, to)
    if (blankLine.test(text)) return fragment
    const previous = previousBlock(next)
    if (previous?.name !== 'Paragraph') return fragment
    if (lineBreaks(input.read(previous.to - offset, next.from - offset)) !== 1) return fragment
    if (lineBreaks(text) > 1) {
      return new TreeFragment(from, previous.to - offset, tree, offset, fragment.openStart, false)
    }
    next = previous
  }
  return fragment
}

/** The Markdown parser given, reusing the parts of a cut paragraph that precede an edit. */
export class LongParagraphParser extends Parser {
  constructor(private readonly markdown: Parser) {
    super()
  }

  createParse(
    input: Input,
    fragments: readonly TreeFragment[],
    ranges: readonly { from: number; to: number }[]
  ): PartialParse {
    return this.markdown.createParse(
      input,
      fragments.map((fragment) => endAtLastCut(fragment, input)),
      ranges
    )
  }
}
