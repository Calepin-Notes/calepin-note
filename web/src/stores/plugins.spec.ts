import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { fakePluginsNative, testEntry } from '@/test/plugins'
import { usePluginsStore } from './plugins'

beforeEach(() => {
  setActivePinia(createPinia())
})

function fakeDocument() {
  return { createElement: document.createElement.bind(document), head: document.createElement('head') }
}

test('is unavailable until started', () => {
  expect(usePluginsStore().available).toBe(false)
})

test('lists the plugins and runs the approved ones at startup', async () => {
  const native = fakePluginsNative([testEntry('on', { id: 'a' }), testEntry('off', { id: 'b' })])
  const importer = vi.fn(async () => ({}))
  const store = usePluginsStore()

  await store.start(native, importer, fakeDocument())

  expect(store.available).toBe(true)
  expect(store.entries).toHaveLength(2)
  expect(store.runs).toEqual({ a: { kind: 'running' } })
  expect(importer).toHaveBeenCalledTimes(1)
  expect(store.reloadNeeded).toBe(false)
})

test('says so when the plugins cannot be listed, and runs none', async () => {
  const native = fakePluginsNative()
  vi.mocked(native.list).mockRejectedValue(new Error('no folder'))
  const store = usePluginsStore()

  await store.start(native, async () => ({}), fakeDocument())

  expect(store.listFailed).toBe(true)
  expect(store.runs).toEqual({})
})

test('approving a plugin asks for a reload', async () => {
  const native = fakePluginsNative([testEntry('off')])
  const store = usePluginsStore()
  await store.start(native, async () => ({}), fakeDocument())

  await store.approve('word-count', 'fp-word-count')

  expect(native.approve).toHaveBeenCalledWith('word-count', 'fp-word-count')
  expect(store.entries[0]?.state).toBe('on')
  expect(store.reloadNeeded).toBe(true)
})

test('a refused approval reads the list again and throws its failure code', async () => {
  const native = fakePluginsNative([testEntry('off')])
  vi.mocked(native.approve).mockRejectedValue('changed')
  const store = usePluginsStore()
  await store.start(native, async () => ({}), fakeDocument())

  await expect(store.approve('word-count', 'old')).rejects.toBe('changed')
  expect(native.list).toHaveBeenCalledTimes(2)
})

test('turning a plugin off reads the list again', async () => {
  const native = fakePluginsNative([testEntry('on')])
  const store = usePluginsStore()
  await store.start(native, async () => ({}), fakeDocument())
  vi.mocked(native.list).mockResolvedValue([testEntry('off')])

  await store.revoke('word-count')

  expect(native.revoke).toHaveBeenCalledWith('word-count')
  expect(store.entries[0]?.state).toBe('off')
  expect(store.reloadNeeded).toBe(true)
})

test('opens the folder through the native side', async () => {
  const native = fakePluginsNative()
  const store = usePluginsStore()
  await store.start(native, async () => ({}), fakeDocument())

  await store.openDir()

  expect(native.openDir).toHaveBeenCalled()
})

test('shows a running plugin whose style sheet did not load', async () => {
  const native = fakePluginsNative([testEntry('on', { styles: 'look.css' })])
  const doc = fakeDocument()
  const store = usePluginsStore()
  await store.start(native, async () => ({}), doc)

  doc.head.querySelector('link')?.dispatchEvent(new Event('error'))
  await Promise.resolve()

  expect(store.runs).toEqual({ 'word-count': { kind: 'stylesFailed' } })
})

test('does not wait for a plugin that takes too long to start', async () => {
  const native = fakePluginsNative([testEntry('on')])
  const store = usePluginsStore()

  await store.start(native, async () => ({ default: () => new Promise(() => undefined) }), fakeDocument(), {
    timeoutMs: 5,
  })

  expect(store.runs).toEqual({ 'word-count': { kind: 'timeout' } })
})
