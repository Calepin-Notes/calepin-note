import { expect, test, vi } from 'vitest'
import { buildTag } from './entities'
import { cleanTagName, countTagUses, findTagByName, resolveTagNames, suggestTags, tagKey } from './tags'

const tag = (id: string, name: string) =>
  buildTag({ userId: 'u', id, now: '2026-01-01T00:00:00.000Z' }, name, 'mint')
const tags = [
  tag('1', 'Idea'),
  tag('2', 'Ideas board'),
  tag('3', 'Big idea'),
  { ...tag('4', 'idea old'), deleted_at: 'x' },
]

test('normalises names', () => {
  expect(cleanTagName('  Big   Idea ')).toBe('Big Idea')
  expect(tagKey('  Big   Idea ')).toBe('big idea')
})

test('finds a tag regardless of case', () => {
  expect(findTagByName(tags, 'IDEA')?.id).toBe('1')
  expect(findTagByName(tags, 'idea old')).toBeUndefined()
})

test('suggests matching tags, prefix matches first, excluding applied ones', () => {
  expect(suggestTags(tags, 'idea', new Set(['1'])).map((t) => t.id)).toEqual(['2', '3'])
})

test('suggests tags by fuzzy search, characters in order', () => {
  expect(suggestTags(tags, 'bgi', new Set()).map((t) => t.id)).toEqual(['3'])
  expect(suggestTags(tags, 'iab', new Set()).map((t) => t.id)).toEqual(['2'])
})

test('counts tag uses among notes', () => {
  const byNote = new Map([
    ['n1', new Set(['a', 'b'])],
    ['n2', new Set(['a'])],
    ['n3', new Set(['c'])],
  ])
  const counts = countTagUses(['n1', 'n2', 'missing'], byNote)
  expect(counts.get('a')).toBe(2)
  expect(counts.get('b')).toBe(1)
  expect(counts.has('c')).toBe(false)
})

test('compares tag names without the browser locale', () => {
  const localeLower = vi.spyOn(String.prototype, 'toLocaleLowerCase').mockReturnValue('broken')

  expect(tagKey('Idea')).toBe('idea')
  localeLower.mockRestore()
})

test('resolves tag names, reusing existing tags and creating the missing ones once', () => {
  const existing = buildTag({ userId: 'u', id: 'idea', now: '2026-12-08T00:00:00.000Z' }, 'Idea', 'mint')
  const create = vi.fn((name: string) =>
    buildTag({ userId: 'u', id: `new-${name}`, now: '2026-12-08T00:00:00.000Z' }, name, 'rose')
  )

  const result = resolveTagNames([existing], ['  work  ', 'IDEA', '', 'Work'], create)

  expect(result.all.map((tag) => tag.id)).toEqual(['new-work', 'idea'])
  expect(result.created.map((tag) => tag.name)).toEqual(['work'])
  expect(create).toHaveBeenCalledOnce()
})
