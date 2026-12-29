import { fencedLines } from '@calepin/shared'

/**
 * A Markdown body without its inline formatting (bold, italic, struck text,
 * inline code, links and images, escapes): the text a reader sees, so that a
 * quoted search finds `launch **party**` (SPEC §8.5). Fenced code and
 * everything else (list markers, headings, HTML) stay as written. Emphasis
 * follows CommonMark closely enough for a search, in one linear pass.
 */

/**
 * What may be formatting: an escape, inline code (two backticks or one), a
 * bracket, the end of a link with its address, a run of emphasis marks. Each
 * attempt stops at the next bracket or backtick: linear on any input.
 */
const inlineSyntax =
  /\\([!-/:-@[-`{-~])|``((?:[^`]|`(?!`))+)``|`([^`]+)`|(!?\[)|(\]\((?:[^()\n]|\([^()\n]*\))*\)|\]\[[^\][\n]*\]|\])|(\*+|_+|~~)/g

/** Where a paragraph, an item or a heading starts: emphasis and links never run past it. */
const blockStart = /\n(?=[ \t]*(?:\n|[>#|]|[-*+][ \t]|\d{1,9}[.)][ \t]))/

/** A run of emphasis marks, and how many of them format something. */
interface MarkRun {
  piece: number
  text: string
  used: number
}

const space = /\s/
const wordCharacter = /[\p{L}\p{N}]/u

/** Whether a run may open or close an emphasis, from the characters around it. */
function flanks(mark: string, before: string, after: string): { opens: boolean; closes: boolean } {
  const opens = after !== '' && !space.test(after)
  const closes = before !== '' && !space.test(before)
  if (mark !== '_') return { opens, closes }
  // `snake_case`: an underscore inside a word is a letter like any other.
  return { opens: opens && !wordCharacter.test(before), closes: closes && !wordCharacter.test(after) }
}

/** Pairs a closing run with the ones open before it; returns whether it closed anything. */
function closeRuns(open: MarkRun[], run: MarkRun): boolean {
  for (let last = open.at(-1); last && run.used < run.text.length; last = open.at(-1)) {
    const count = Math.min(last.text.length - last.used, run.text.length - run.used)
    last.used += count
    run.used += count
    if (last.used === last.text.length) open.pop()
  }
  return run.used > 0
}

function plainBlock(text: string): string {
  const pieces: string[] = []
  const runs: MarkRun[] = []
  const openRuns: Record<string, MarkRun[]> = { '*': [], _: [], '~': [] }
  const openBrackets: number[] = []
  let end = 0
  for (const match of text.matchAll(inlineSyntax)) {
    const [whole, escaped, doubleCode, code, opening, closing, marks] = match
    pieces.push(text.slice(end, match.index))
    end = match.index + whole.length
    if (opening !== undefined) {
      openBrackets.push(pieces.length)
      pieces.push(whole)
    } else if (closing !== undefined) {
      const bracket = openBrackets.pop()
      const isLink = bracket !== undefined && closing.length > 1
      if (isLink) pieces[bracket] = ''
      pieces.push(isLink ? '' : whole)
    } else if (marks !== undefined) {
      const mark = marks.charAt(0)
      const open = openRuns[mark] ?? []
      const run = { piece: pieces.length, text: marks, used: 0 }
      const { opens, closes } = flanks(mark, text.charAt(match.index - 1), text.charAt(end))
      runs.push(run)
      if (!(closes && closeRuns(open, run)) && opens) open.push(run)
      pieces.push(whole)
    } else {
      pieces.push(escaped ?? doubleCode ?? code ?? whole)
    }
  }
  for (const run of runs) pieces[run.piece] = run.text.slice(run.used)
  return pieces.join('') + text.slice(end)
}

const anySyntax = /[\\`[*_~]/

export function withoutInlineFormatting(body: string): string {
  if (!anySyntax.test(body)) return body
  const lines = body.split('\n')
  const fenced = fencedLines(lines)
  const plain: string[] = []
  let start = 0
  // Stretches of lines, code or not, one after the other.
  for (let line = 1; line <= lines.length; line += 1) {
    if (line < lines.length && fenced[line] === fenced[start]) continue
    const text = lines.slice(start, line).join('\n')
    plain.push(fenced[start] ? text : text.split(blockStart).map(plainBlock).join('\n'))
    start = line
  }
  return plain.join('\n')
}
