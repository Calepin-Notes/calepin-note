// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const source = fileURLToPath(new URL('..', import.meta.url))

// shared/src/brand.spec.ts checks the contrast of this token in every theme (issue #324).
test('gives every placeholder one color, from a token', () => {
  const css = readFileSync(join(source, 'styles/main.css'), 'utf8')

  expect(css).toMatch(/\n {2}::placeholder \{\s*color: var\(--color-cocoa-soft\);/)
})

test('leaves no component choosing its own placeholder color', () => {
  const offenders = readdirSync(source, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.vue'))
    .filter((path) => readFileSync(join(source, path), 'utf8').includes('placeholder:text-'))

  expect(offenders).toEqual([])
})
