import { describe, expect, test } from 'vitest'
import { buildAssistantPrompt } from './entities'
import { duplicatePrompts, isSamePrompt, sortPrompts } from './assistant_prompt_records'

const now = '2026-12-30T10:00:00.000Z'
const later = '2026-12-30T11:00:00.000Z'
const prompt = (id: string, name = 'Translate', instruction = 'Into English.', created = now) =>
  buildAssistantPrompt({ userId: 'u', id, now: created }, { name, instruction })

describe('duplicatePrompts', () => {
  test('the prompt with the smallest id is kept, its exact copies are deleted', () => {
    const removed = duplicatePrompts([prompt('b'), prompt('a'), prompt('c')], later)

    expect(removed.map((item) => [item.id, item.deleted_at, item.updated_at])).toEqual([
      ['b', later, later],
      ['c', later, later],
    ])
  })

  test('prompts that differ by their name or their instruction are all kept', () => {
    expect(
      duplicatePrompts([prompt('a'), prompt('b', 'Other'), prompt('c', 'Translate', 'x')], later)
    ).toEqual([])
  })

  test('a deleted prompt does not make a copy of a live one', () => {
    expect(duplicatePrompts([{ ...prompt('a'), deleted_at: now }, prompt('b')], later)).toEqual([])
  })

  test('nothing to do without prompts', () => {
    expect(duplicatePrompts([], later)).toEqual([])
  })
})

test('two prompts are the same with the same name and instruction, whatever the rest', () => {
  expect(isSamePrompt(prompt('a'), prompt('b', undefined, undefined, later))).toBe(true)
  expect(isSamePrompt(prompt('a'), prompt('a', 'Other'))).toBe(false)
})

test('prompts are listed in the order they were created, then by id', () => {
  const sorted = sortPrompts([prompt('a', 'x', 'x', later), prompt('c'), prompt('b')])

  expect(sorted.map((item) => item.id)).toEqual(['b', 'c', 'a'])
})
