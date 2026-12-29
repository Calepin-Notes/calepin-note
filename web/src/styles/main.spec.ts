// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

// shared/src/brand.spec.ts checks the contrast of `accent-strong` (focus ring) on every surface of
// every theme: these tests hold the app to that token, opaque.
const source = fileURLToPath(new URL('..', import.meta.url))
const css = readFileSync(new URL('./main.css', import.meta.url), 'utf8')
const templates = readdirSync(source, { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.vue'))
  .map((path) => ({ path, text: readFileSync(join(source, path), 'utf8') }))

test('draws the focus rings with an opaque token whose contrast is checked', () => {
  const outlines = [...css.matchAll(/outline: (2px[^;]*);/g)].map(([, value]) => value)

  expect(outlines.length).toBeGreaterThanOrEqual(4)
  expect(new Set(outlines)).toEqual(new Set(['2px solid var(--color-accent-strong)', '2px solid var(--color-ink)']))
})

test('leaves no component drawing its focus with accent, under 3:1 on some surfaces', () => {
  const offenders = templates.filter(({ text }) => /outline-accent(?!-strong)|focus-visible:border-accent(?!-strong)/.test(text))

  expect(offenders.map(({ path }) => path)).toEqual([])
})
