import { expect, test } from 'vitest'
import { cycleCase, joinSelectedLines, sortSelectedLines } from './line_commands'
import { run } from './test_state'

const en = () => 'en'

test('joins the current line with the next one', () => {
  expect(run(joinSelectedLines, 'a|\n- b\nc')).toBe('a b|\nc')
})

test('joins every selected line', () => {
  expect(run(joinSelectedLines, '[a\nb\nc]')).toBe('a b c|')
})

test('does nothing on the last line', () => {
  expect(run(joinSelectedLines, 'only|')).toBe('only|')
})

test('sorts the selected lines', () => {
  expect(run(sortSelectedLines(en), '[pear\nApple\nfig]\nzzz')).toBe('[Apple\nfig\npear]\nzzz')
})

test('cycles the case of the selection', () => {
  expect(run(cycleCase(en), '[hello world]')).toBe('[HELLO WORLD]')
  expect(run(cycleCase(en), '[HELLO WORLD]')).toBe('[Hello World]')
})

test('changes the case of the word under the cursor', () => {
  expect(run(cycleCase(en), 'say hel|lo')).toBe('say HEL|LO')
})
