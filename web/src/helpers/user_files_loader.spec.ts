import { afterEach, expect, test, vi } from 'vitest'
import { fakePluginHost, testApiSource } from '@/test/plugins'
import type { UserFilesInfo, UserFilesNative } from './desktop_user_files'
import {
  addUserStyles,
  linkStyleSheet,
  loadUserFiles,
  runUserInit,
  userStylesAttribute,
} from './user_files_loader'

function fakeNative(info: Partial<UserFilesInfo> = {}): UserFilesNative {
  return {
    info: vi.fn(async () => ({ dir: '/data', init: true, styles: true, ...info })),
    openDir: vi.fn(async () => undefined),
    url: vi.fn(async (name: string) => `userfiles://localhost/${name}`),
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

/** A head outside the page: the test, not jsdom, says whether the sheet loads. */
function fakeDocument() {
  const head = document.createElement('head')
  head.append(document.createElement('style'))
  return { createElement: document.createElement.bind(document), head }
}

function userLink(doc: ReturnType<typeof fakeDocument>): HTMLLinkElement | null {
  return doc.head.querySelector(`link[${userStylesAttribute}]`)
}

test('adds the style sheet last in the head, from the scheme', async () => {
  const doc = fakeDocument()
  const loading = addUserStyles(fakeNative(), doc)
  await vi.waitFor(() => expect(userLink(doc)).not.toBeNull())

  const link = userLink(doc)
  link?.dispatchEvent(new Event('load'))

  expect(await loading).toBe(true)
  expect(link?.rel).toBe('stylesheet')
  expect(link?.getAttribute('href')).toBe('userfiles://localhost/styles.css')
  expect(doc.head.lastElementChild).toBe(link)
})

test('resolves to false when the sheet does not load', async () => {
  const doc = fakeDocument()
  const loading = addUserStyles(fakeNative(), doc)
  await vi.waitFor(() => expect(userLink(doc)).not.toBeNull())

  userLink(doc)?.dispatchEvent(new Event('error'))

  expect(await loading).toBe(false)
})

test('runs init.js from the scheme', async () => {
  const importer = vi.fn(async () => ({}))

  const state = await runUserInit(fakeNative(), { importer })

  expect(state).toEqual({ kind: 'loaded' })
  expect(importer).toHaveBeenCalledWith('userfiles://localhost/init.js')
})

test('keeps what init.js throws and goes on', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const importer = vi.fn(async () => {
    throw new ReferenceError('notes is not defined')
  })

  const state = await runUserInit(fakeNative(), { importer })

  expect(state).toEqual({ kind: 'failed', message: 'notes is not defined' })
})

test("calls init.js's default export with the plugin API, as init.js", async () => {
  const host = fakePluginHost()
  const activate = vi.fn((api: { plugin: unknown; ui: { notify(text: string): void } }) =>
    api.ui.notify('hello')
  )

  const state = await runUserInit(fakeNative(), {
    importer: async () => ({ default: activate }),
    api: testApiSource(host),
  })

  expect(state).toEqual({ kind: 'loaded' })
  expect(activate.mock.calls[0]?.[0].plugin).toEqual({ id: 'init.js', name: 'init.js', version: '' })
  expect(host.notify).toHaveBeenCalledWith({ id: 'init.js', name: 'init.js' }, 'hello')
})

test('reports a failing default export of init.js', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const importer = async () => ({
    default: () => {
      throw new Error('nope')
    },
  })

  const state = await runUserInit(fakeNative(), { importer, api: testApiSource() })

  expect(state).toEqual({ kind: 'failed', message: 'nope' })
})

test('reports both files and their folder', async () => {
  const result = await loadUserFiles(fakeNative(), Promise.resolve(true), { importer: async () => ({}) })

  expect(result).toEqual({ dir: '/data', styles: { kind: 'loaded' }, init: { kind: 'loaded' } })
})

test('never imports an init.js that is not there', async () => {
  const importer = vi.fn(async () => ({}))

  const result = await loadUserFiles(fakeNative({ init: false, styles: false }), Promise.resolve(false), {
    importer,
  })

  expect(importer).not.toHaveBeenCalled()
  expect(result.init).toEqual({ kind: 'missing' })
  expect(result.styles).toEqual({ kind: 'missing' })
})

test('marks a linked style sheet with the attribute and value given', () => {
  const doc = fakeDocument()

  void linkStyleSheet(doc, 'userfiles://localhost/plugins/p/look.css', 'data-plugin-styles', 'p')

  const link = doc.head.querySelector('link[data-plugin-styles="p"]')
  expect(link?.getAttribute('href')).toBe('userfiles://localhost/plugins/p/look.css')
})
