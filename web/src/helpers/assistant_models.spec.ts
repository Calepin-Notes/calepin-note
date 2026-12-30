import { expect, test } from 'vitest'
import { openaiModelIds } from './assistant_models'

test('reads the identifiers, each once, in alphabetical order', () => {
  const body = { object: 'list', data: [{ id: 'b' }, { id: ' a ' }, { id: 'b' }] }

  expect(openaiModelIds(body, 'openai')).toEqual(['a', 'b'])
})

test('ignores the entries without an identifier', () => {
  expect(openaiModelIds({ data: [null, 'x', {}, { id: 3 }, { id: '' }, { id: 'a' }] }, 'custom')).toEqual([
    'a',
  ])
})

test('takes the resource prefix off the models of Gemini only', () => {
  const body = { data: [{ id: 'models/gemini-pro' }] }

  expect(openaiModelIds(body, 'gemini')).toEqual(['gemini-pro'])
  expect(openaiModelIds(body, 'custom')).toEqual(['models/gemini-pro'])
})

test.each([[null], [undefined], ['text'], [{}], [{ data: 'x' }], [[]]])(
  '%j is not a list of models',
  (body) => {
    expect(openaiModelIds(body, 'openai')).toBeNull()
  }
)
