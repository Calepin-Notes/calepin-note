import { expect, test } from 'vitest'
import { parseAgentRulesChoice } from './agent_rules'

test('reads a stored choice', () => {
  expect(parseAgentRulesChoice(JSON.stringify({ notebookId: 'n1', locale: 'fr' }))).toEqual({
    notebookId: 'n1',
    locale: 'fr',
  })
})

test.each([null, '', 'not json', '42', '[]', 'null'])('%j counts as nothing chosen', (raw) => {
  expect(parseAgentRulesChoice(raw)).toEqual({ notebookId: null, locale: null })
})

test('drops an unknown language and an empty or malformed notebook id, each on its own', () => {
  expect(parseAgentRulesChoice(JSON.stringify({ notebookId: 'n1', locale: 'de' }))).toEqual({
    notebookId: 'n1',
    locale: null,
  })
  expect(parseAgentRulesChoice(JSON.stringify({ notebookId: '', locale: 'en' }))).toEqual({
    notebookId: null,
    locale: 'en',
  })
  expect(parseAgentRulesChoice(JSON.stringify({ notebookId: 7 }))).toEqual({ notebookId: null, locale: null })
})
