import { expect, test } from 'vitest'
import { buildNotebook } from './entities'
import { reconcileDefaultNotebooks } from './default_notebook'

const now = '2026-12-08T00:00:00.000Z'
const later = '2026-12-08T01:00:00.000Z'
const notebook = (id: string, isDefault: boolean) =>
  buildNotebook({ userId: 'u', id, now }, { name: id, parentId: null, position: 1, isDefault })

test('the default notebook with the smallest id keeps the flag', () => {
  const changed = reconcileDefaultNotebooks([notebook('0190-b', true), notebook('0190-a', true), notebook('0190-c', true)], later)

  expect(changed.map((item) => [item.id, item.is_default, item.updated_at])).toEqual([
    ['0190-b', false, later],
    ['0190-c', false, later],
  ])
})

test('nothing to fix with one default notebook', () => {
  expect(reconcileDefaultNotebooks([notebook('a', true), notebook('b', false)], later)).toEqual([])
})

test('deleted notebooks are ignored', () => {
  const deleted = { ...notebook('0', true), deleted_at: now }

  expect(reconcileDefaultNotebooks([deleted, notebook('a', true)], later)).toEqual([])
})

test('nothing to fix without notebooks', () => {
  expect(reconcileDefaultNotebooks([], later)).toEqual([])
})
