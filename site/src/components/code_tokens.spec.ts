import { expect, test } from 'vitest'
import { connectExamples, ruleExample, scriptExample } from '../i18n/agent_examples'
import { codeTokens, codeWords, type CodeLanguage } from './code_tokens'

test('gives back every example of the site unchanged', () => {
  const examples: [string, CodeLanguage][] = [
    [connectExamples.claude_code, 'shell'],
    [connectExamples.codex, 'shell'],
    [connectExamples.json, 'json'],
    [ruleExample('My project', 'en'), 'markdown'],
    [scriptExample({ title: 'Backup finished', tag: 'scripts' }), 'shell'],
  ]
  for (const [code, language] of examples) {
    for (const line of code.split('\n')) {
      expect(codeTokens(line, language).map((token) => token.text).join('')).toBe(line)
      expect(codeWords(line, language).flat().map((token) => token.text).join('')).toBe(line)
    }
  }
})

test('tells the options, the strings and the value to replace of a command', () => {
  expect(codeTokens('claude mcp-x --header "Bearer cpn_…"', 'shell')).toEqual([
    { text: 'claude mcp-x ', kind: 'plain' },
    { text: '--header', kind: 'option' },
    { text: ' ', kind: 'plain' },
    { text: '"Bearer ', kind: 'string' },
    { text: 'cpn_…', kind: 'placeholder' },
    { text: '"', kind: 'string' },
  ])
})

test('tells the keys of a JSON object from its values', () => {
  expect(codeTokens('  "type": "http",', 'json')).toEqual([
    { text: '  ', kind: 'plain' },
    { text: '"type"', kind: 'key' },
    { text: ': ', kind: 'plain' },
    { text: '"http"', kind: 'string' },
    { text: ',', kind: 'plain' },
  ])
})

test('gives no token for an empty line', () => {
  expect(codeTokens('', 'markdown')).toEqual([])
})

test('keeps a word of several colors in one group, apart from the spaces', () => {
  const words = codeWords('export A="cpn_…" (`b`)', 'shell').map((word) => word.map((token) => token.text))
  expect(words).toEqual([['export'], [' '], ['A=', '"', 'cpn_…', '"'], [' '], ['(`b`)']])
})
