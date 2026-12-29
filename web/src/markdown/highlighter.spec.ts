import { expect, test } from 'vitest'
import { plainCodeHtml } from '@/helpers/code_html'
import { cachedHighlight, highlightBlocks, supportedLanguages } from './highlighter'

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
