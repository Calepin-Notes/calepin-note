import { expect, test } from 'vitest'
import { changeCase, joinLines, nextCase, sortLines } from './line_commands'

test('joins lines with single spaces and drops markers', () => {
  expect(joinLines(['- first  ', '  - second', '> third', '1. [x] fourth'])).toBe('- first second third fourth')
})

test('joins nothing into an empty string', () => {
  expect(joinLines([])).toBe('')
  expect(joinLines(['a', '', 'b'])).toBe('a b')
})

test('sorts lines ignoring case, numbers in natural order', () => {
  expect(sortLines(['b', 'A', 'item 10', 'item 2'], 'en')).toEqual(['A', 'b', 'item 2', 'item 10'])
  expect(sortLines(['été', 'Eau', 'zèbre'], 'fr')).toEqual(['Eau', 'été', 'zèbre'])
})

test('changes case', () => {
  expect(changeCase('Hello world', 'upper', 'en')).toBe('HELLO WORLD')
  expect(changeCase('HeLLo', 'lower', 'en')).toBe('hello')
  expect(changeCase('éCOLE de (paris)', 'title', 'fr')).toBe('École De (Paris)')
})

test('cycles lower, upper, title', () => {
  expect(nextCase('abc', 'en')).toBe('upper')
  expect(nextCase('ABC', 'en')).toBe('title')
  expect(nextCase('Abc', 'en')).toBe('lower')
})
