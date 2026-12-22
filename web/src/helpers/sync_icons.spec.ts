import { expect, test } from 'vitest'
import { syncStateIcons } from './sync_icons'

test('gives each sync state its own icon', () => {
  expect(Object.keys(syncStateIcons).sort()).toEqual(['error', 'offline', 'pending', 'synced'])
  expect(new Set(Object.values(syncStateIcons)).size).toBe(4)
})
