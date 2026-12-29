import { expect, test } from 'vitest'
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
