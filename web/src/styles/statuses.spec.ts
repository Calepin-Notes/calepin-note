// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

// Pastels classify (helpers/pastel.ts, helpers/note_status.ts); the statuses have their own
// tokens, whose contrasts shared/src/brand.spec.ts checks in every theme (issue #296).
const source = fileURLToPath(new URL('..', import.meta.url))
const templates = readdirSync(source, { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.vue'))
  .map((path) => ({ path, text: readFileSync(join(source, path), 'utf8') }))

test('leaves no component telling a status with a pastel', () => {
  const offenders = templates.filter(({ text }) =>
    /(?:bg|border|text)-(?:rose|mint|sun|lavender)\b/.test(text)
  )

  // Letters found by a search are highlighted in sun: neither a class nor a status.
  expect(offenders.map(({ path }) => path)).toEqual([join('components', 'notes', 'HighlightedText.vue')])
})

test('leaves no alert icon in the accent color', () => {
  const offenders = templates.filter(({ text }) =>
    /<(?:TriangleAlert|CircleAlert)\b[^>]*text-accent/.test(text)
  )

  expect(offenders.map(({ path }) => path)).toEqual([])
})
