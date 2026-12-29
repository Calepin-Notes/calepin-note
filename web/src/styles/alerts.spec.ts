import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from 'vitest'
import { alertTokens } from '@calepin/shared/brand'
import { alertTypes } from '@/markdown/env'

/** The preview and the editor draw each kind of alert in its own color (issue #321). */

const styles = readFileSync(resolve(import.meta.dirname, 'main.css'), 'utf8')

test('names a color for every kind of alert the renderer knows', () => {
  expect(Object.keys(alertTokens).sort()).toEqual([...alertTypes].sort())
})

test.each(Object.entries(alertTokens))('draws the %s alerts of the preview in %s', (kind, token) => {
  const rule = new RegExp(`\\.markdown-alert-${kind} \\{\\s*--alert-color: var\\(--color-${token}\\);`)
  expect(styles).toMatch(rule)
})
