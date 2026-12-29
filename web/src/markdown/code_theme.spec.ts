// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { codeTokens } from '@calepin/shared/brand'
import { exportStylesheet } from '@/helpers/html_document'
import { codeRole, codeTheme } from './code_theme'
import { cachedHighlight, highlightBlocks } from './highlighter'

// Shiki stops coloring a line after a while: with the clock standing still, never here.
beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(0)
})
afterEach(() => {
  vi.restoreAllMocks()
})

const roles = [...codeTokens, 'deleted', 'inserted']

/** Words of a highlighted block, each with its role. */
async function wordsOf(code: string, lang: string): Promise<Record<string, string>> {
  await highlightBlocks([{ code, lang }])
  const html = cachedHighlight(code, lang) ?? ''
  const spans = html.matchAll(/<span class="syntax-(\w+)"[^>]*>([^<]*)<\/span>/g)
  return Object.fromEntries([...spans].map(([, role = '', word = '']) => [word.trim(), role]))
}

test('gives every role a mark of its own', () => {
  const marks = (codeTheme.tokenColors ?? []).map(({ settings }) => settings.foreground)

  expect(new Set(marks.map((mark) => codeRole(mark)).filter(Boolean))).toEqual(new Set(roles))
  expect(codeRole('#000000')).toBeNull()
  expect(codeRole(undefined)).toBeNull()
})

test('reads the roles of TypeScript', async () => {
  const code = "// note\nexport class Note {}\nfunction read(id: string) { return `a ${read}` + 'b' + 42 }\n"

  expect(await wordsOf(code, 'ts')).toMatchObject({
    '// note': 'comment',
    class: 'keyword',
    Note: 'type',
    id: 'property',
    42: 'constant',
  })
  expect(cachedHighlight(code, 'ts')).toMatch(/syntax-string">[^<]*b/)
})

test('reads the keys of JSON, the tags of HTML and the lines of a diff', async () => {
  expect(await wordsOf('{ "a": "text", "b": true }\n', 'json')).toMatchObject({ true: 'constant' })
  expect(cachedHighlight('{ "a": "text", "b": true }\n', 'json')).toMatch(/syntax-property">[^<]*a/)
  expect(await wordsOf('<a href="x">y</a>\n', 'html')).toMatchObject({ a: 'type', href: 'property' })
  expect(await wordsOf('-old\n+new\n', 'diff')).toEqual({ '-old': 'deleted', '+new': 'inserted' })
})

test('every role has its color in the style sheet of the app and in the one of exported files', () => {
  const app = readFileSync(fileURLToPath(new URL('../styles/main.css', import.meta.url)), 'utf8')
  const exported = exportStylesheet()

  expect(roles.filter((role) => !app.includes(`.syntax-${role} {`))).toEqual([])
  expect(roles.filter((role) => !exported.includes(`.syntax-${role}{color:#`))).toEqual([])
})
