import { expect, test } from 'vitest'
import { mountWithStores } from '@/test/components'
import { testEntry, testManifest } from '@/test/plugins'
import PluginRow from './PluginRow.vue'

test('shows the name, version, author and description of a plugin', () => {
  const wrapper = mountWithStores(PluginRow, {
    entry: testEntry('off', { author: 'Jane', description: 'Counts words.' }),
  })

  expect(wrapper.text()).toContain('Word count')
  expect(wrapper.text()).toContain('Version 1.0.0')
  expect(wrapper.text()).toContain('by Jane')
  expect(wrapper.text()).toContain('Counts words.')
  expect(wrapper.get('[data-testid="plugin-state"]').text()).toBe('Off')
})

test('emits the switch of a plugin the app can run', async () => {
  const wrapper = mountWithStores(PluginRow, { entry: testEntry('off') })

  await wrapper.get('input[type="checkbox"]').setValue(true)

  expect(wrapper.emitted('toggle')).toEqual([[true]])
})

test('shows a changed plugin off, with why', () => {
  const wrapper = mountWithStores(PluginRow, { entry: testEntry('changed') })

  expect((wrapper.get('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(false)
  expect(wrapper.text()).toContain('Its files changed since you turned it on')
})

test('tells what became of an approved plugin at startup', () => {
  const wrapper = mountWithStores(PluginRow, {
    entry: testEntry('on'),
    run: { kind: 'failed', message: 'x is not defined' },
  })

  expect(wrapper.get('[data-testid="plugin-state"]').text()).toBe('Failed: x is not defined')
})

test('has no switch for a folder that is not a plugin, and says why', () => {
  const wrapper = mountWithStores(PluginRow, {
    entry: { state: 'invalid', folder: 'broken', reason: 'manifest_missing' },
  })

  expect(wrapper.find('input').exists()).toBe(false)
  expect(wrapper.text()).toContain('broken')
  expect(wrapper.get('[data-testid="plugin-state"]').text()).toBe('Not a plugin: no manifest.json.')
})

test('tells which app version an incompatible plugin needs', () => {
  const wrapper = mountWithStores(PluginRow, {
    entry: { state: 'incompatible', manifest: testManifest({ minAppVersion: '2.0' }), appVersion: '0.1.0' },
  })

  expect(wrapper.find('input').exists()).toBe(false)
  expect(wrapper.text()).toContain('Needs version 2.0 of the app or later (this one is 0.1.0).')
})

test('offers to forget the approval of a changed plugin', async () => {
  const wrapper = mountWithStores(PluginRow, { entry: testEntry('changed') })

  await wrapper.get('button').trigger('click')

  expect(wrapper.text()).toContain('Forget the approval of Word count')
  expect(wrapper.emitted('forget')).toHaveLength(1)
})

test('offers nothing to forget for a plugin that is not changed', () => {
  const wrapper = mountWithStores(PluginRow, { entry: testEntry('on') })

  expect(wrapper.find('button').exists()).toBe(false)
})

test('tells a plugin that took too long to start', () => {
  const wrapper = mountWithStores(PluginRow, { entry: testEntry('on'), run: { kind: 'timeout' } })

  expect(wrapper.get('[data-testid="plugin-state"]').text()).toBe(
    'Took too long to start: the next plugins did not wait for it.'
  )
})
