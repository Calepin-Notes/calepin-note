import { expect, test } from 'vitest'
import { toggleTaskLine } from './task_toggle'

test('checks and unchecks a task', () => {
  expect(toggleTaskLine('a\n- [ ] buy', 2)).toBe('a\n- [x] buy')
  expect(toggleTaskLine('  1. [X] done', 1)).toBe('  1. [ ] done')
  expect(toggleTaskLine('> - [ ] quoted', 1)).toBe('> - [x] quoted')
})

test('leaves other lines and missing lines alone', () => {
  expect(toggleTaskLine('- item [ ]', 1)).toBe('- item [ ]')
  expect(toggleTaskLine('- [ ] a', 5)).toBe('- [ ] a')
  expect(toggleTaskLine('', 0)).toBe('')
})
