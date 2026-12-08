import { expect, test } from 'vitest'
import { messages } from './index'

function keysOf(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) {
    return [prefix]
  }
  return Object.entries(value).flatMap(([key, child]) => keysOf(child, prefix ? `${prefix}.${key}` : key))
}

test('fr and en expose exactly the same keys', () => {
  expect(keysOf(messages.fr).sort()).toEqual(keysOf(messages.en).sort())
})

test('no translation is empty', () => {
  const values = [messages.fr, messages.en].flatMap((tree) =>
    keysOf(tree).map((path) =>
      path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], tree)
    )
  )
  expect(values.every((value) => typeof value === 'string' && value.trim().length > 0)).toBe(true)
})
