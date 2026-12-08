import { expect, test } from 'vitest'
import { Book, Leaf } from 'lucide-vue-next'
import { isNotebookIcon, notebookIconComponent, notebookIconNames } from './notebook_icons'

test('lists the curated icons', () => {
  expect(notebookIconNames).toContain('leaf')
  expect(new Set(notebookIconNames).size).toBe(notebookIconNames.length)
})

test('recognises known icon names only', () => {
  expect(isNotebookIcon('leaf')).toBe(true)
  expect(isNotebookIcon('toString')).toBe(false)
  expect(isNotebookIcon(null)).toBe(false)
})

test('resolves a component with a fallback', () => {
  expect(notebookIconComponent('leaf')).toBe(Leaf)
  expect(notebookIconComponent(null)).toBe(Book)
  expect(notebookIconComponent('unknown')).toBe(Book)
})
