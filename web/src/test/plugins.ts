import { vi } from 'vitest'
import type { PluginEntry, PluginManifest, PluginsNative } from '@/helpers/desktop_plugins'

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
