import { expect, test } from 'vitest'
import en from '@/locales/en/shortcuts.json'
import fr from '@/locales/fr/shortcuts.json'
import { withSetup } from '@/test/components'
import { spokenKeys } from '@/helpers/key_display'
import { useKeyNames } from './useKeyNames'

test('tells a binding in words', () => {
  const { result } = withSetup(useKeyNames)
  expect(result.spoken('mod+alt+space')).toBe('Control Alt Space')
  expect(result.spoken('g a')).toBe('G then A')
})

test('lists the bindings of a command inside a sentence', () => {
  const { result } = withSetup(useKeyNames)
  expect(result.listed(['mod+t', 'mod+alt+t'])).toBe('Ctrl+T or Ctrl+Alt+T')
  expect(result.listed([])).toBe('')
})

test.each([
  ['en', en.shortcuts.keys],
  ['fr', fr.shortcuts.keys],
])('every named key has a word in %s', (_locale, names) => {
  const keys = ['space', 'plus', 'enter', 'escape', 'tab', 'backspace', 'delete', 'insert', 'home', 'end']
  const arrows = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown']
  const punctuation = [...",.;:?!/\\[]-='`"]
  const modifiers = ['ctrl+mod+alt+shift+a']
  const bindings = [...keys, ...arrows, ...punctuation, ...modifiers]
  const used = bindings.flatMap((binding) =>
    [true, false].flatMap((apple) => spokenKeys(binding, apple).flat())
  )
  const missing = used.filter(({ name }) => name && !Object.hasOwn(names, name))
  expect(missing).toEqual([])
  expect(used.filter(({ name }) => name).length).toBeGreaterThan(60)
})
