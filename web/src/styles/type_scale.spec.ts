// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

// One name for the 14px text and four title levels (issue #303). Tailwind says nothing about a
// class that no longer exists: the element just takes the size around it.
const source = fileURLToPath(new URL('..', import.meta.url))
const files = readdirSync(source, { recursive: true, encoding: 'utf8' })
  .filter((path) => /\.(?:vue|css|ts)$/.test(path) && !path.endsWith('.spec.ts'))
  .map((path) => ({ path, text: readFileSync(join(source, path), 'utf8') }))

test('names the 14px text size `text-sm` only', () => {
  const offenders = files.filter(({ text }) => /text-ui|leading-ui/.test(text))

  expect(offenders.map(({ path }) => path)).toEqual([])
})

test('gives titles a level, not a size and a weight of their own', () => {
  const headings = files
    .filter(({ path }) => path.endsWith('.vue'))
    .flatMap(({ path, text }) => (text.match(/<h[1-6]\b[^>]*>/g) ?? []).map((tag) => ({ path, tag })))
  const offenders = headings.filter(({ tag }) =>
    /\b(?:text-(?:sm|base|lg|\dxl|xl)|font-(?:semibold|bold|extrabold|black))\b/.test(tag)
  )

  expect(headings.length).toBeGreaterThan(20)
  expect(offenders).toEqual([])
})
