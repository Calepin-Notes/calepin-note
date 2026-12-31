import { afterEach, expect, test, vi } from 'vitest'
import { ensureSyntaxTree, type LanguageSupport } from '@codemirror/language'
import { insertNewlineContinueMarkup, markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { TreeFragment, type Tree } from '@lezer/common'
import { MarkdownParser, Subscript, Superscript } from '@lezer/markdown'
import { markdownSupport } from './markdown_support'

const support = markdownSupport()
/** The same Markdown without the cuts. */
const uncut = markdown({ base: markdownLanguage, extensions: [Subscript, Superscript] })

function plainLines(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `Line ${index} of one paragraph, with a few plain words`)
}

function mixedLines(count: number): string[] {
  return Array.from(
    { length: count },
    (_, index) => `Line ${index} with *emphasis*, \`code\` and a [link](https://example.com).`
  )
}

function parse(doc: string, language: LanguageSupport = support): Tree {
  return language.language.parser.parse(doc)
}

/** Every node as `Name from-to`, without the paragraphs. */
function inlineNodes(tree: Tree): string[] {
  const found: string[] = []
  tree.iterate({
    enter: ({ name, from, to }) => {
      if (name !== 'Paragraph') found.push(`${name} ${from}-${to}`)
    },
  })
  return found
}

function allNodes(tree: Tree): string[] {
  const found: string[] = []
  tree.iterate({ enter: ({ name, from, to }) => void found.push(`${name} ${from}-${to}`) })
  return found
}

function countOf(tree: Tree, name: string): number {
  return allNodes(tree).filter((node) => node.startsWith(`${name} `)).length
}

/** The tree of an edited text, parsed from the one before like the editor does. */
function reparse(tree: Tree, before: string, change: { from: number; to: number; insert: string }) {
  const { from, to, insert } = change
  const doc = before.slice(0, from) + insert + before.slice(to)
  const fragments = TreeFragment.applyChanges(TreeFragment.addTree(tree), [
    { fromA: from, toA: to, fromB: from, toB: from + insert.length },
  ])
  return { doc, tree: support.language.parser.parse(doc, fragments) }
}

/** Characters whose inline Markdown is read while `action` runs: the work a key press costs. */
function inlineWork(action: () => void): number {
  const spy = vi.spyOn(MarkdownParser.prototype, 'parseInline')
  action()
  const work = spy.mock.calls.reduce((sum, [text]) => sum + text.length, 0)
  spy.mockRestore()
  return work
}

afterEach(() => vi.restoreAllMocks())

test('cuts a very long paragraph into parts, each starting on a line', () => {
  const doc = plainLines(2000).join('\n')
  const parts: { from: number; to: number }[] = []
  parse(doc).iterate({
    enter: ({ name, from, to }) => void (name === 'Paragraph' && parts.push({ from, to })),
  })

  expect(parts.length).toBeGreaterThan(10)
  expect(parts[0]?.from).toBe(0)
  expect(parts.at(-1)?.to).toBe(doc.length)
  parts.slice(1).forEach(({ from }, index) => {
    expect(from).toBe((parts[index]?.to ?? 0) + 1)
    expect(doc[from - 1]).toBe('\n')
  })
})

test('gives every inline node the uncut paragraph has', () => {
  const doc = mixedLines(1500).join('\n')

  const tree = parse(doc)

  expect(countOf(tree, 'Paragraph')).toBeGreaterThan(10)
  expect(inlineNodes(tree)).toEqual(inlineNodes(parse(doc, uncut)))
})

test('never cuts inside emphasis, code or a link that spans two or three lines', () => {
  const doc = Array.from({ length: 600 }, (_, index) =>
    index % 2
      ? `Start ${index} of **strong text\nthat goes on ${index}\nand ends** here, then \`code\nover\` two lines`
      : `See ${index} [a link\nof two lines ${index}](https://example.com) and more`
  ).join('\n')

  const tree = parse(doc)

  expect(countOf(tree, 'Paragraph')).toBeGreaterThan(5)
  expect(inlineNodes(tree)).toEqual(inlineNodes(parse(doc, uncut)))
})

test.each([
  [
    'code over two lines, close together',
    (i: number) => `See ${i} \`code\nover ${i}\` two lines\nplain ${i}`,
  ],
  ['hard breaks', (i: number) => (i % 2 ? `Verse ${i}\\` : `Verse ${i} goes on`)],
  ['pipes', (i: number) => `2026-01-01 | INFO ${i} | see [x](https://example.com)`],
  ['hashtags and decimal numbers', (i: number) => (i % 2 ? `#tag${i} text` : `2.${i} litres of *water*`)],
])('keeps the inline nodes of a cut paragraph with %s', (_name, lineOf) => {
  const doc = Array.from({ length: 1500 }, (_, index) => lineOf(index)).join('\n')

  const tree = parse(doc)

  expect(countOf(tree, 'Paragraph')).toBeGreaterThan(5)
  expect(inlineNodes(tree)).toEqual(inlineNodes(parse(doc, uncut)))
})

test.each([
  ['the same line again and again', 'the same words'],
  ['emphasis over every line break', 'end* of one and *start'],
  ['a hard break on every line', 'the same verse\\'],
])('cuts a paragraph made of %s, with parts of bounded length', (_name, line) => {
  const doc = Array.from({ length: 10_000 }, () => line).join('\n')
  const lengths: number[] = []

  parse(doc).iterate({
    enter: ({ name, from, to }) => void (name === 'Paragraph' && lengths.push(to - from)),
  })

  expect(Math.max(...lengths)).toBeLessThan(33_000)
})

test('starts no table and no link definition the uncut paragraph does not have', () => {
  const definitions = Array.from({ length: 1000 }, (_, index) => `[a\\]${index}]: https://example.com`)
  const texts = [
    ['Notes | draft', ...plainLines(300), '| a | b |', '| - | - |', '| 1 | 2 |'],
    ['Intro', ...definitions],
  ]
  for (const lines of texts) {
    const doc = lines.join('\n')
    expect(inlineNodes(parse(doc))).toEqual(inlineNodes(parse(doc, uncut)))
  }
})

test.each([
  ['a paragraph of ordinary length', plainLines(30).join('\n')],
  [
    'a long table',
    ['| a | b |', '| - | - |', ...plainLines(500).map((line) => `| ${line} | x |`)].join('\n'),
  ],
  ['a table whose rows have no pipe', ['| a |', '| - |', ...plainLines(500)].join('\n')],
  ['a long paragraph in a list item', `- ${plainLines(500).join('\n')}`],
  ['a long task', `- [x] ${plainLines(500).join('\n  ')}`],
  ['a quote going on without its marks', `> ${plainLines(500).join('\n')}`],
  [
    'numbered lines that do not start a list',
    `Intro\n${plainLines(500)
      .map((line, index) => `${index + 2}. ${line}`)
      .join('\n')}`,
  ],
  [
    'indented lines that are not code',
    `Intro\n${plainLines(500)
      .map((line) => `      ${line}`)
      .join('\n')}`,
  ],
  ['a long code block', `\`\`\`\n${plainLines(500).join('\n')}\n\`\`\``],
])('leaves %s as it was', (_name, doc) => {
  expect(allNodes(parse(doc))).toEqual(allNodes(parse(doc, uncut)))
})

test('cuts a long quote and keeps its marks', () => {
  const doc = plainLines(500)
    .map((line) => `> ${line}`)
    .join('\n')

  const tree = parse(doc)

  expect(countOf(tree, 'Blockquote')).toBe(1)
  expect(countOf(tree, 'Paragraph')).toBeGreaterThan(3)
  expect(countOf(tree, 'QuoteMark')).toBe(500)
})

test('gives the same tree after any edit as a parse from scratch', () => {
  // A fixed sequence of pseudo-random numbers (Park–Miller): a failure can be played again.
  let seed = 52
  const random = (limit: number) => (seed = (seed * 48_271) % 2_147_483_647) % limit
  const inserts = [
    'x',
    '\n',
    '\n\n',
    '',
    ' *a* ',
    '**',
    '`',
    '\n# Title\n',
    '\n- item\n',
    '> ',
    '|',
    '\n---\n',
    '\n```\n',
  ]
  const texts = [
    plainLines(400).join('\n'),
    mixedLines(300).join('\n'),
    mixedLines(300)
      .map((line) => `> ${line}`)
      .join('\n'),
    Array.from({ length: 300 }, (_, i) => `a | ${i} \`code\nover\` *b\nc* ${i} | d`).join('\n'),
    `# Title\n${mixedLines(200).join('\n')}\n\n- item\n- item\n\n${plainLines(200).join('\n')}`,
  ]
  for (const text of texts) {
    let current = { doc: text, tree: parse(text) }
    for (let step = 0; step < 60; step += 1) {
      const from = random(current.doc.length + 1)
      const to = Math.min(from + (random(3) ? 0 : random(120)), current.doc.length)
      const insert = inserts[random(inserts.length)] ?? ''
      current = reparse(current.tree, current.doc, { from, to, insert })
      expect(allNodes(current.tree)).toEqual(allNodes(parse(current.doc)))
    }
  }
})

test.each([
  ['plain text', plainLines(10_000).join('\n')],
  ['emphasis, code and links', mixedLines(10_000).join('\n')],
  [
    'a quote',
    mixedLines(10_000)
      .map((line) => `> ${line}`)
      .join('\n'),
  ],
])('a key press in 10,000 lines of %s reads a small part of them again', (_name, doc) => {
  const tree = parse(doc)
  const middle = doc.indexOf('Line 5000') + 6

  for (const from of [3, middle, doc.length]) {
    for (const insert of ['x', '\n']) {
      const work = inlineWork(() => reparse(tree, doc, { from, to: from, insert }))
      expect(work).toBeGreaterThan(0)
      expect(work).toBeLessThan(doc.length / 10)
    }
  }
})

test('typing in the editor state reads a small part of the paragraph again', () => {
  const doc = mixedLines(5000).join('\n')
  const opened = EditorState.create({ doc, extensions: support })
  ensureSyntaxTree(opened, doc.length, 60_000)
  let state = opened.update({}).state

  const work = inlineWork(() => {
    for (const letter of 'fluid')
      state = state.update({ changes: { from: state.doc.length, insert: letter } }).state
  })

  expect(state.doc.length).toBe(doc.length + 5)
  expect(work).toBeLessThan(doc.length / 2)
})

test('keeps the Markdown keys working in a cut paragraph', () => {
  const doc = plainLines(500)
    .map((line) => `> ${line}`)
    .join('\n')
  let state = EditorState.create({ doc, selection: { anchor: doc.length }, extensions: support })
  ensureSyntaxTree(state, doc.length, 60_000)
  state = state.update({}).state

  const handled = insertNewlineContinueMarkup({
    state,
    dispatch: (transaction) => (state = transaction.state),
  })

  expect(handled).toBe(true)
  expect(markdownLanguage.isActiveAt(state, 3)).toBe(true)
  expect(state.doc.line(state.doc.lines).text).toBe('> ')
})
