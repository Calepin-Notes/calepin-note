import { afterEach, expect, test, vi } from 'vitest'
import { fakePluginHost, fakePluginsNative, testApiSource, testEntry, testManifest } from '@/test/plugins'
import {
  loadPlugins,
  pluginStylesAttribute,
  runnablePlugins,
  runPlugin,
  withinTime,
  type PluginRunContext,
} from './plugin_loader'

afterEach(() => {
  vi.restoreAllMocks()
})

/** A head outside the page: jsdom loads nothing there. */
function fakeDocument() {
  return { createElement: document.createElement.bind(document), head: document.createElement('head') }
}

function context(overrides: Partial<PluginRunContext> = {}): PluginRunContext {
  return {
    native: fakePluginsNative(),
    importer: async () => ({}),
    doc: fakeDocument(),
    api: testApiSource(),
    ...overrides,
  }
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

  const state = await runPlugin(testManifest({ main: 'src/index.js' }), context({ importer }))

  expect(state).toEqual({ kind: 'running' })
  expect(importer).toHaveBeenCalledWith('userfiles://localhost/plugins/word-count/src/index.js')
  expect(activate).toHaveBeenCalledWith(
    expect.objectContaining({ plugin: { id: 'word-count', name: 'Word count', version: '1.0.0' } })
  )
})

test('waits for an async activate', async () => {
  let done = false
  const importer = async () => ({
    default: async () => {
      await Promise.resolve()
      done = true
    },
  })

  await runPlugin(testManifest(), context({ importer }))

  expect(done).toBe(true)
})

test('runs a module without a default export for its side effects', async () => {
  const state = await runPlugin(testManifest(), context())

  expect(state).toEqual({ kind: 'running' })
})

test('links the styles a plugin declares, marked with its id', async () => {
  const doc = fakeDocument()

  await runPlugin(testManifest({ styles: 'look.css' }), context({ doc }))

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
    [testEntry('on', { id: 'a' }), testEntry('on', { id: 'b' })],
    context({ native, importer })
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

  await loadPlugins([testEntry('on', { id: 'a' }), testEntry('on', { id: 'b' })], context({ importer }))

  expect(order).toEqual(['a', 'b'])
})

test('goes on with the next plugin when one takes too long to start', async () => {
  const second = vi.fn()
  const importer = async (url: string) => ({
    default: url.includes('/a/') ? () => new Promise(() => undefined) : second,
  })

  const states = await loadPlugins(
    [testEntry('on', { id: 'a' }), testEntry('on', { id: 'b' })],
    context({ importer }),
    5
  )

  expect(states).toEqual({ a: { kind: 'timeout' }, b: { kind: 'running' } })
  expect(second).toHaveBeenCalled()
})

test("tells when a plugin's style sheet does not load", async () => {
  const doc = fakeDocument()
  const onStylesFailed = vi.fn()

  await runPlugin(testManifest({ styles: 'look.css' }), context({ doc, onStylesFailed }))
  doc.head.querySelector(`link[${pluginStylesAttribute}]`)?.dispatchEvent(new Event('error'))
  await Promise.resolve()

  expect(onStylesFailed).toHaveBeenCalledWith('word-count')
})

test("says nothing when a plugin's style sheet loads", async () => {
  const doc = fakeDocument()
  const onStylesFailed = vi.fn()

  await runPlugin(testManifest({ styles: 'look.css' }), context({ doc, onStylesFailed }))
  doc.head.querySelector(`link[${pluginStylesAttribute}]`)?.dispatchEvent(new Event('load'))
  await Promise.resolve()

  expect(onStylesFailed).not.toHaveBeenCalled()
})

test('lets a plugin add to the app through its API', async () => {
  const host = fakePluginHost()
  const importer = async () => ({
    default: (api: { commands: { register(command: unknown): void } }) =>
      api.commands.register({ id: 'count', label: 'Count words', run: () => undefined }),
  })

  await runPlugin(testManifest(), context({ importer, api: testApiSource(host) }))

  expect(host.added).toEqual([{ kind: 'commands', key: 'word-count.count' }])
})

test('marks a plugin failed when it registers something invalid', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const importer = async () => ({
    default: (api: { commands: { register(command: unknown): void } }) =>
      api.commands.register({ id: 'Bad id' }),
  })

  const state = await runPlugin(testManifest(), context({ importer }))

  expect(state.kind).toBe('failed')
})

test('settles with the late value when a run takes too long', async () => {
  expect(await withinTime(new Promise(() => undefined), 1, 'late')).toBe('late')
  expect(await withinTime(Promise.resolve('done'), 50, 'late')).toBe('done')
})
