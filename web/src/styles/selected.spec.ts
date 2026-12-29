// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const source = fileURLToPath(new URL('..', import.meta.url))
const templates = readdirSync(source, { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.vue'))
  .map((path) => ({ path, text: readFileSync(join(source, path), 'utf8') }))

// Calepin's accent is a red, close to an invalid field: a chosen card read as an error (issue #328).
test('no chosen card or option is framed in the accent color', () => {
  const accentBorder = /(?<![\w-])(?:has-checked:|aria-pressed:)?(?:border|ring)-accent(?:-strong)?(?![\w-])/
  const allowed = [
    // The bar of a quote, in the sample of a theme.
    join('components', 'theme', 'ThemePreview.vue'),
    // Where a dragged notebook will land, and the element a tour step points at.
    join('components', 'sidebar', 'NotebookTreeItem.vue'),
    join('components', 'base', 'BaseAnchoredPopover.vue'),
  ]
  const offenders = templates.filter(({ text }) => accentBorder.test(text)).map(({ path }) => path)

  expect(offenders.filter((path) => !allowed.includes(path))).toEqual([])
})
