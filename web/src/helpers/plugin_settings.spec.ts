import { expect, test } from 'vitest'
import { testEntry, testManifest } from '@/test/plugins'
import type { PluginEntry } from './desktop_plugins'
import {
  approvedIds,
  canForgetPlugin,
  canTogglePlugin,
  isPluginApproved,
  pluginDisplayState,
  pluginKey,
  pluginManifest,
  pluginStateLabel,
} from './plugin_settings'

const invalid: PluginEntry = { state: 'invalid', folder: 'broken', reason: 'id_mismatch' }
const incompatible: PluginEntry = {
  state: 'incompatible',
  manifest: testManifest({ minAppVersion: '2.0' }),
  appVersion: '0.1.0',
}

test('refines an approved plugin with what became of it at startup', () => {
  expect(pluginDisplayState(testEntry('on'), undefined)).toBe('on')
  expect(pluginDisplayState(testEntry('on'), { kind: 'running' })).toBe('running')
  expect(pluginDisplayState(testEntry('on'), { kind: 'failed', message: null })).toBe('failed')
  expect(pluginDisplayState(testEntry('changed'), { kind: 'running' })).toBe('changed')
  expect(pluginDisplayState(invalid, undefined)).toBe('invalid')
})

test('keys a row by plugin id, or by folder when it is not a plugin', () => {
  expect(pluginKey(testEntry('off'))).toBe('word-count')
  expect(pluginKey(invalid)).toBe('broken')
  expect(pluginManifest(invalid)).toBeNull()
  expect(pluginManifest(incompatible)?.id).toBe('word-count')
})

test('offers a switch only for a plugin the app can run', () => {
  expect(canTogglePlugin(testEntry('off'))).toBe(true)
  expect(canTogglePlugin(testEntry('changed'))).toBe(true)
  expect(canTogglePlugin(incompatible)).toBe(false)
  expect(canTogglePlugin(invalid)).toBe(false)
  expect(isPluginApproved(testEntry('changed'))).toBe(false)
  expect(isPluginApproved(testEntry('on'))).toBe(true)
})

test('lists the approved ids in a stable order', () => {
  const entries = [testEntry('on', { id: 'b' }), testEntry('off', { id: 'c' }), testEntry('on', { id: 'a' })]

  expect(approvedIds(entries)).toBe('a\nb')
})

test('labels each state with its parameters', () => {
  expect(pluginStateLabel(invalid, undefined)).toEqual({ key: 'invalid', params: {}, reason: 'id_mismatch' })
  expect(pluginStateLabel(incompatible, undefined)).toEqual({
    key: 'incompatible',
    params: { min: '2.0', app: '0.1.0' },
  })
  expect(pluginStateLabel(testEntry('on'), { kind: 'failed', message: 'boom' })).toEqual({
    key: 'failedWith',
    params: { message: 'boom' },
  })
  expect(pluginStateLabel(testEntry('on'), { kind: 'failed', message: null })).toEqual({
    key: 'failed',
    params: {},
  })
  expect(pluginStateLabel(testEntry('off'), undefined)).toEqual({ key: 'off', params: {} })
})

test('tells a plugin that took too long or whose styles did not load', () => {
  expect(pluginDisplayState(testEntry('on'), { kind: 'timeout' })).toBe('timeout')
  expect(pluginStateLabel(testEntry('on'), { kind: 'stylesFailed' })).toEqual({
    key: 'stylesFailed',
    params: {},
  })
})

test('offers to forget only the approval of a changed plugin', () => {
  expect(canForgetPlugin(testEntry('changed'))).toBe(true)
  expect(canForgetPlugin(testEntry('on'))).toBe(false)
  expect(canForgetPlugin(testEntry('off'))).toBe(false)
  expect(canForgetPlugin(invalid)).toBe(false)
})
