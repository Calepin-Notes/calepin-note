import { expect, test } from 'vitest'
import { createPluginApi, isPluginModule } from './api'

test('gives a plugin its own identity, frozen', () => {
  const api = createPluginApi({ id: 'p', name: 'P', version: '1.0.0' })

  expect(api.plugin).toEqual({ id: 'p', name: 'P', version: '1.0.0' })
  expect(Object.isFrozen(api)).toBe(true)
  expect(Object.isFrozen(api.plugin)).toBe(true)
})

test('copies only the identity out of a manifest', () => {
  const manifest = { id: 'p', name: 'P', version: '1', main: 'main.js', author: 'Jane' }

  expect(Object.keys(createPluginApi(manifest).plugin)).toEqual(['id', 'name', 'version'])
})

test('reads a default export from objects only', () => {
  expect(isPluginModule({ default: () => undefined })).toBe(true)
  expect(isPluginModule(null)).toBe(false)
  expect(isPluginModule('module')).toBe(false)
})
