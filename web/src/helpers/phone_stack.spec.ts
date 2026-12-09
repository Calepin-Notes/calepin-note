import { expect, test } from 'vitest'
import { paneFromQuery, parentPane, queryForPane, shownPane } from './phone_stack'

test('reads the step from the URL query', () => {
  expect(paneFromQuery({ pane: 'list' })).toBe('list')
  expect(paneFromQuery({ pane: 'editor' })).toBe('editor')
})

test('falls back to the sidebar for a missing or unknown step', () => {
  expect(paneFromQuery({})).toBe('sidebar')
  expect(paneFromQuery({ pane: 'sidebar' })).toBe('sidebar')
  expect(paneFromQuery({ pane: 'elsewhere' })).toBe('sidebar')
  expect(paneFromQuery({ pane: ['list'] })).toBe('sidebar')
})

test('writes a step into the query, keeping the other parameters', () => {
  expect(queryForPane({ q: 'x' }, 'editor')).toEqual({ q: 'x', pane: 'editor' })
  expect(queryForPane({ q: 'x', pane: 'list' }, 'sidebar')).toEqual({ q: 'x' })
})

test('goes one step down the stack', () => {
  expect(parentPane('editor')).toBe('list')
  expect(parentPane('list')).toBe('sidebar')
  expect(parentPane('sidebar')).toBe('sidebar')
})

test('shows the list instead of an editor without a note', () => {
  expect(shownPane('editor', false)).toBe('list')
  expect(shownPane('editor', true)).toBe('editor')
  expect(shownPane('sidebar', false)).toBe('sidebar')
})
