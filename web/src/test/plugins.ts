import { vi } from 'vitest'
import type { PluginEntry, PluginManifest, PluginsNative } from '@/helpers/desktop_plugins'
import * as autocomplete from '@codemirror/autocomplete'
import * as commands from '@codemirror/commands'
import * as language from '@codemirror/language'
import * as state from '@codemirror/state'
import * as view from '@codemirror/view'
import {
  createPluginApi,
  type PluginApi,
  type PluginApiSource,
  type PluginCodeMirror,
  type PluginHost,
} from '@/plugins/api'
import type { Locale } from '@calepin/shared'
import { i18n } from '@/i18n'
import { usePluginRegistryStore } from '@/stores/plugin_registry'

/** A plugin manifest for tests (`word-count` unless changed). */
export function testManifest(overrides: Partial<PluginManifest> = {}): PluginManifest {
  return {
    id: 'word-count',
    name: 'Word count',
    version: '1.0.0',
    description: null,
    author: null,
    main: 'main.js',
    styles: null,
    minAppVersion: null,
    ...overrides,
  }
}

/** An entry of `plugins_list` in `state`, for the manifest given. */
export function testEntry(
  state: 'off' | 'on' | 'changed',
  overrides: Partial<PluginManifest> = {}
): PluginEntry {
  return { state, manifest: testManifest(overrides), fingerprint: `fp-${overrides.id ?? 'word-count'}` }
}

/** A native side listing `entries`, files under `userfiles://localhost/plugins/`. */
export function fakePluginsNative(entries: PluginEntry[] = []): PluginsNative {
  return {
    list: vi.fn(async () => entries),
    approve: vi.fn(async (id: string, fingerprint: string) => ({
      state: 'on' as const,
      manifest: testManifest({ id }),
      fingerprint,
    })),
    revoke: vi.fn(async () => undefined),
    openDir: vi.fn(async () => undefined),
    url: vi.fn(async (id: string, path: string) => `userfiles://localhost/plugins/${id}/${path}`),
  }
}

/** A plugin host keeping what plugins add in plain arrays. */
export function fakePluginHost(): PluginHost & { added: { kind: string; key: string }[] } {
  const added: { kind: string; key: string }[] = []
  return {
    added,
    locale: () => 'en',
    add: (kind, item) => added.push({ kind, key: item.key }),
    addEditorExtension: (owner) => added.push({ kind: 'editorExtension', key: owner.id }),
    addMarkdownRule: (owner) => added.push({ kind: 'markdownRule', key: owner.id }),
    notify: vi.fn(),
    editorView: () => null,
  }
}

/** The app's CodeMirror modules, as plugins get them (imported at once in tests). */
export const testCodeMirror: PluginCodeMirror = Object.freeze({
  autocomplete,
  commands,
  language,
  state,
  view,
})

/** What the plugins' API is built from in tests. */
export function testApiSource(host: PluginHost = fakePluginHost()): PluginApiSource {
  return { host, codemirror: async () => testCodeMirror }
}

/**
 * Runs an example plugin's `activate` against the plugin registry store (an
 * active Pinia is needed), the app in `locale`.
 */
export async function activateExample(
  activate: (api: PluginApi) => unknown,
  owner: { id: string; name: string },
  locale: Locale
): Promise<void> {
  i18n.global.locale.value = locale
  await activate(
    createPluginApi({ ...owner, version: '1.0.0' }, usePluginRegistryStore().host, testCodeMirror)
  )
}
