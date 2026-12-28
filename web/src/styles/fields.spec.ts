// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const source = fileURLToPath(new URL('..', import.meta.url))
const templates = readdirSync(source, { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.vue'))
  .map((path) => ({ path, text: readFileSync(join(source, path), 'utf8') }))
const using = (pattern: RegExp) => templates.filter(({ text }) => pattern.test(text)).map(({ path }) => path)

// A focused field and an invalid one looked alike (issue #316).
test('no field shows its focus with the color of its border', () => {
  expect(using(/focus(-within)?:border-/)).toEqual([])
})

test('invalid fields take the danger color, never the accent', () => {
  expect(using(/aria-\[invalid=true\]:border-(?!danger)/)).toEqual([])
  expect(using(/aria-\[invalid=true\]:border-danger/).length).toBeGreaterThan(0)
})
