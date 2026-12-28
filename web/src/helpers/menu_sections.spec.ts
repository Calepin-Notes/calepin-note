import { expect, test } from 'vitest'
import { menuSections } from './menu_sections'

interface Item {
  key: string
  group?: string
}

test('keeps items without a group in one section', () => {
  const items: Item[] = [{ key: 'a' }, { key: 'b' }]

  expect(menuSections(items)).toEqual([{ label: null, items }])
})

test('starts a section where the group changes', () => {
  const en: Item = { key: 'en', group: 'Language' }
  const fr: Item = { key: 'fr', group: 'Language' }
  const settings: Item = { key: 'settings' }

  expect(menuSections([en, fr, settings])).toEqual([
    { label: 'Language', items: [en, fr] },
    { label: null, items: [settings] },
  ])
})

test('gives no section for an empty menu', () => {
  expect(menuSections([])).toEqual([])
})
