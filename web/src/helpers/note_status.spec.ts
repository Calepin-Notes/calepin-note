import { expect, test } from 'vitest'
import { noteStatuses } from '@calepin/shared'
import { countByStatus, filterableStatuses, statusIcons, statusTones } from './note_status'

test('covers every status', () => {
  expect(Object.keys(statusIcons).sort()).toEqual([...noteStatuses].sort())
  expect(Object.keys(statusTones).sort()).toEqual([...noteStatuses].sort())
})

test('excludes "none" from the filters', () => {
  expect(filterableStatuses).toEqual(['active', 'on_hold', 'completed', 'dropped'])
})

test('counts notes per status', () => {
  const counts = countByStatus([{ status: 'active' }, { status: 'active' }, { status: 'none' }])
  expect(counts.get('active')).toBe(2)
  expect(counts.get('dropped')).toBeUndefined()
})
