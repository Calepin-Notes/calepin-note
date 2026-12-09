import { expect, test } from 'vitest'
import { formatCommands, formatKeys } from './format_actions'
import { run } from './test_state'

test('has a command for every formatting action', () => {
  expect(formatKeys.every((key) => typeof formatCommands[key] === 'function')).toBe(true)
})

test('inline code wraps the selection in backticks', () => {
  expect(run(formatCommands.code, '[word]')).toBe('`[word]`')
})

test('headings and lists change the kind of the line', () => {
  expect(run(formatCommands.h2, 'Title|')).toBe('## Title|')
  expect(run(formatCommands.bullet, 'item|')).toBe('- item|')
  expect(run(formatCommands.ordered, 'item|')).toBe('1. item|')
  expect(run(formatCommands.task, 'item|')).toBe('- [ ] item|')
})

test('the alert action inserts a note alert', () => {
  expect(run(formatCommands.alert, '|')).toContain('> [!NOTE]')
})
