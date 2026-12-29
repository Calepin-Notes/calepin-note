// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

// shared/src/brand.spec.ts checks the contrast of `control`, `hover`, `selected` and `veil` in
// every theme: these tests hold the components to them (issues #298 and #315).
const source = fileURLToPath(new URL('..', import.meta.url))
const templates = readdirSync(source, { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.vue'))
  .map((path) => ({ path, text: readFileSync(join(source, path), 'utf8') }))
const using = (pattern: RegExp) => templates.filter(({ text }) => pattern.test(text)).map(({ path }) => path)

test('no field is drawn with the hairline color, under 3:1', () => {
  const fields = templates.flatMap(({ path, text }) =>
    [...text.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)].map(([tag]) => ({ path, tag }))
  )

  expect(fields.filter(({ tag }) => /\bborder-line\b/.test(tag)).map(({ path }) => path)).toEqual([])
  expect(fields.filter(({ tag }) => /\bborder-control\b/.test(tag)).length).toBeGreaterThan(3)
})

test('rows and buttons under the cursor share one hover color', () => {
  expect(
    using(/(?<!has-)hover:bg-(?:surface-muted|page|surface|selected)(?![\w/-])|hover:bg-selected\//)
  ).toEqual([])
  expect(using(/hover:bg-hover/).length).toBeGreaterThan(5)
})

test('dialogs veil the page with the token that also shows in dark themes', () => {
  expect(using(/backdrop:bg-scrim\/[1-5]/)).toEqual([])
  expect(using(/backdrop:bg-veil/)).toEqual([
    join('components', 'app', 'CommandPalette.vue'),
    join('components', 'base', 'BaseDialog.vue'),
  ])
})
