import { afterEach, expect, test, vi } from 'vitest'
import { fakePluginsNative, testEntry, testManifest } from '@/test/plugins'
import { loadPlugins, pluginStylesAttribute, runnablePlugins, runPlugin } from './plugin_loader'

afterEach(() => {
  vi.restoreAllMocks()
})

/** A head outside the page: jsdom loads nothing there. */
function fakeDocument() {
  return { createElement: document.createElement.bind(document), head: document.createElement('head') }
}

test('runs only the approved plugins with unchanged files', () => {
  const entries = [
    testEntry('on', { id: 'a' }),
    testEntry('off', { id: 'b' }),
    testEntry('changed', { id: 'c' }),
    { state: 'invalid' as const, folder: 'd', reason: 'manifest_missing' as const },
  ]

  expect(runnablePlugins(entries).map((manifest) => manifest.id)).toEqual(['a'])
})

test('imports the entry module and calls its default export with the plugin API', async () => {
  const activate = vi.fn()
  const importer = vi.fn(async () => ({ default: activate }))

  const state = await runPlugin(
    fakePluginsNative(),
    testManifest({ main: 'src/index.js' }),
    importer,
    fakeDocument()
  )

  expect(state).toEqual({ kind: 'running' })
  expect(importer).toHaveBeenCalledWith('userfiles://localhost/plugins/word-count/src/index.js')
  expect(activate).toHaveBeenCalledWith({
    plugin: { id: 'word-count', name: 'Word count', version: '1.0.0' },
  })
})

test('waits for an async activate', async () => {
  let done = false
  const importer = async () => ({
    default: async () => {
      await Promise.resolve()
      done = true
    },
  })

  await runPlugin(fakePluginsNative(), testManifest(), importer, fakeDocument())

  expect(done).toBe(true)
})

test('runs a module without a default export for its side effects', async () => {
  const state = await runPlugin(fakePluginsNative(), testManifest(), async () => ({}), fakeDocument())

  expect(state).toEqual({ kind: 'running' })
})

test('links the styles a plugin declares, marked with its id', async () => {
  const doc = fakeDocument()

  await runPlugin(fakePluginsNative(), testManifest({ styles: 'look.css' }), async () => ({}), doc)

  const link = doc.head.querySelector(`link[${pluginStylesAttribute}="word-count"]`)
  expect(link?.getAttribute('href')).toBe('userfiles://localhost/plugins/word-count/look.css')
})

test('keeps what a plugin throws and goes on with the next one', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const native = fakePluginsNative()
  const second = vi.fn()
  const importer = vi.fn(async (url: string) =>
    url.includes('/a/')
      ? {
          default: () => {
            throw new Error('broken')
          },
        }
      : { default: second }
  )

  const states = await loadPlugins(
    native,
    [testEntry('on', { id: 'a' }), testEntry('on', { id: 'b' })],
    importer,
    fakeDocument()
  )

  expect(states).toEqual({ a: { kind: 'failed', message: 'broken' }, b: { kind: 'running' } })
  expect(second).toHaveBeenCalled()
})

test('runs the plugins one after the other, in the listed order', async () => {
  const order: string[] = []
  const importer = async (url: string) => ({
    default: async () => {
      await new Promise((resolve) => setTimeout(resolve, url.includes('/a/') ? 5 : 0))
      order.push(url.includes('/a/') ? 'a' : 'b')
    },
  })

  await loadPlugins(
    fakePluginsNative(),
    [testEntry('on', { id: 'a' }), testEntry('on', { id: 'b' })],
    importer,
    fakeDocument()
  )

  expect(order).toEqual(['a', 'b'])
})

test('goes on with the next plugin when one takes too long to start', async () => {
  const second = vi.fn()
  const importer = async (url: string) => ({
    default: url.includes('/a/') ? () => new Promise(() => undefined) : second,
  })

  const states = await loadPlugins(
    fakePluginsNative(),
    [testEntry('on', { id: 'a' }), testEntry('on', { id: 'b' })],
    importer,
    fakeDocument(),
    { timeoutMs: 5 }
  )

  expect(states).toEqual({ a: { kind: 'timeout' }, b: { kind: 'running' } })
  expect(second).toHaveBeenCalled()
})

test("tells when a plugin's style sheet does not load", async () => {
  const doc = fakeDocument()
  const onStylesFailed = vi.fn()

  await runPlugin(
    fakePluginsNative(),
    testManifest({ styles: 'look.css' }),
    async () => ({}),
    doc,
    onStylesFailed
  )
  doc.head.querySelector(`link[${pluginStylesAttribute}]`)?.dispatchEvent(new Event('error'))
  await Promise.resolve()

  expect(onStylesFailed).toHaveBeenCalledWith('word-count')
})

test("says nothing when a plugin's style sheet loads", async () => {
  const doc = fakeDocument()
  const onStylesFailed = vi.fn()

  await runPlugin(
    fakePluginsNative(),
    testManifest({ styles: 'look.css' }),
    async () => ({}),
    doc,
    onStylesFailed
  )
  doc.head.querySelector(`link[${pluginStylesAttribute}]`)?.dispatchEvent(new Event('load'))
  await Promise.resolve()

  expect(onStylesFailed).not.toHaveBeenCalled()
})
