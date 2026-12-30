import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { plainCodeHtml } from '@/helpers/code_html'
import { cachedHighlight, hasCutHighlights, highlightBlocks, supportedLanguages } from './highlighter'

/** The clock stands still: how fast the machine is changes nothing. */
beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(0)
})
afterEach(() => {
  vi.restoreAllMocks()
})

/** The clock moves by `step` ms each time it is read, like on a device busy with something else. */
function slowClock(step: number): void {
  let now = 0
  vi.spyOn(Date, 'now').mockImplementation(() => (now += step))
}

test('supports more than 100 languages, aliases included', async () => {
  const languages = await supportedLanguages()
  expect(languages.size).toBeGreaterThan(100)
  expect(languages.has('ts')).toBe(true)
  expect(languages.has('python')).toBe(true)
})

test('highlights a block once and caches the result', async () => {
  const block = { code: 'const answer = 42\n', lang: 'ts' }
  expect(cachedHighlight(block.code, block.lang)).toBeNull()
  expect(await highlightBlocks([block])).toBe(true)
  const html = cachedHighlight(block.code, block.lang)
  expect(html).toContain('<span class="line">')
  expect(html).toContain('<span class="syntax-keyword">const</span>')
  // No color: the style sheet of the page has them, theme by theme.
  expect(html).not.toContain('style=')
  expect(await highlightBlocks([block])).toBe(false)
})

test('leaves unknown languages plain', async () => {
  expect(await highlightBlocks([{ code: 'x', lang: 'not-a-language' }])).toBe(false)
  expect(cachedHighlight('x', 'not-a-language')).toBeNull()
})

test('leaves very long blocks plain', async () => {
  const code = 'x\n'.repeat(15_000)
  expect(await highlightBlocks([{ code, lang: 'ts' }])).toBe(false)
  expect(cachedHighlight(code, 'ts')).toBeNull()
})

test('leaves a very long line plain, and colors the lines around it', async () => {
  const longLine = 'let a = 1; '.repeat(100)
  const code = `let b = 2\n${longLine}\nlet c = 3\n`

  expect(await highlightBlocks([{ code, lang: 'ts' }])).toBe(true)

  const lines = cachedHighlight(code, 'ts')?.split('\n') ?? []
  expect(lines.map((line) => line.includes('syntax-'))).toEqual([true, false, true])
  expect(lines[1]).toContain(longLine)
})

test.each([
  ['a final newline', 'let a = 1\nlet b = 2\n', 2],
  ['no final newline', 'let a = 1\nlet b = 2', 2],
  ['an empty last line', 'let a = 1\n\n', 2],
  ['only a newline', '\n', 1],
])('writes as many lines as the plain block with %s', async (_, code, count) => {
  const lines = (html: string | null) => html?.match(/<span class="line">/g)?.length
  await highlightBlocks([{ code, lang: 'js' }])
  expect(lines(plainCodeHtml(code))).toBe(count)
  expect(lines(cachedHighlight(code, 'js'))).toBe(count)
})

test('colors a block again when the time limit cut it', async () => {
  const block = { code: 'export class Note {}\n', lang: 'ts' }
  slowClock(600)
  expect(await highlightBlocks([block])).toBe(true)
  expect(cachedHighlight(block.code, block.lang)).not.toContain('syntax-keyword')
  expect(hasCutHighlights([block])).toBe(true)

  vi.spyOn(Date, 'now').mockReturnValue(0)
  expect(await highlightBlocks([block])).toBe(true)

  expect(cachedHighlight(block.code, block.lang)).toContain('<span class="syntax-keyword">class</span>')
  expect(hasCutHighlights([block])).toBe(false)
  expect(await highlightBlocks([block])).toBe(false)
})

test('gives up on a block that is always cut', async () => {
  const block = { code: 'export class Always {}\n', lang: 'ts' }
  slowClock(600)
  let tries = 0
  while (tries < 10 && (await highlightBlocks([block]))) tries += 1

  expect(tries).toBe(2)
  expect(hasCutHighlights([block])).toBe(false)
  expect(cachedHighlight(block.code, block.lang)).toContain('export class Always {}')
})

test('never tries again a block that took seconds', async () => {
  const block = { code: 'export class Costly {}\n', lang: 'ts' }
  slowClock(5_000)

  expect(await highlightBlocks([block])).toBe(true)

  expect(hasCutHighlights([block])).toBe(false)
  expect(await highlightBlocks([block])).toBe(false)
})
