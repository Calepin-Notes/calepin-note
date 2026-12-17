import { USER_FILES_SCHEME } from './desktop_user_files'

/**
 * Local plugins of the desktop app (SPEC §8.10, issue #210), as the SPA
 * sees them: the native side (desktop/src-tauri/src/plugins.rs) finds the
 * folders of `plugins/`, checks their manifests, keeps the approvals with
 * the fingerprint of the files approved, and serves the files of the
 * plugins that run through the `userfiles` scheme.
 */

/** The app's commands (declared in desktop/src-tauri/build.rs). */
export const pluginsCommands = {
  list: 'plugins_list',
  approve: 'plugins_approve',
  revoke: 'plugins_revoke',
  openDir: 'plugins_open_dir',
} as const

export interface PluginManifest {
  id: string
  name: string
  version: string
  description: string | null
  author: string | null
  /** Entry module, relative to the plugin's folder. */
  main: string
  styles: string | null
  minAppVersion: string | null
}

/** Why a folder is not a plugin (`Reason` on the native side). */
export const pluginInvalidReasons = [
  'manifest_missing',
  'manifest_unreadable',
  'invalid_id',
  'id_mismatch',
  'missing_field',
  'invalid_path',
  'main_missing',
  'styles_missing',
  'invalid_version',
  'symlink',
  'too_large',
  'unreadable',
] as const
export type PluginInvalidReason = (typeof pluginInvalidReasons)[number]

export type PluginEntry =
  | { state: 'off' | 'on' | 'changed'; manifest: PluginManifest; fingerprint: string }
  | { state: 'incompatible'; manifest: PluginManifest; appVersion: string }
  | { state: 'invalid'; folder: string; reason: PluginInvalidReason }

/** Why an approval was refused (`approve` on the native side). */
export const pluginApproveFailures = ['changed', 'invalid', 'incompatible', 'invalid_id'] as const
export type PluginApproveFailure = (typeof pluginApproveFailures)[number] | 'unknown'

export function pluginApproveFailure(error: unknown): PluginApproveFailure {
  return pluginApproveFailures.find((failure) => failure === error) ?? 'unknown'
}

export interface PluginsNative {
  list(): Promise<PluginEntry[]>
  /** Approves the plugin with the fingerprint the user saw; rejects with a failure code. */
  approve(id: string, fingerprint: string): Promise<PluginEntry>
  revoke(id: string): Promise<void>
  openDir(): Promise<void>
  /** Address of one of a plugin's files through the scheme. */
  url(id: string, path: string): Promise<string>
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

export function isPluginManifest(value: unknown): value is PluginManifest {
  if (typeof value !== 'object' || value === null) return false
  const manifest = value as Record<string, unknown>
  const required = [manifest.id, manifest.name, manifest.version, manifest.main].every(isString)
  const optional = [manifest.description, manifest.author, manifest.styles, manifest.minAppVersion].every(
    isNullableString
  )
  return required && optional
}

/** Whether `value` is one entry of `plugins_list`. */
export function isPluginEntry(value: unknown): value is PluginEntry {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Record<string, unknown>
  if (entry.state === 'invalid') {
    return isString(entry.folder) && pluginInvalidReasons.some((reason) => reason === entry.reason)
  }
  if (entry.state === 'incompatible') return isPluginManifest(entry.manifest) && isString(entry.appVersion)
  const known = entry.state === 'off' || entry.state === 'on' || entry.state === 'changed'
  return known && isPluginManifest(entry.manifest) && isString(entry.fingerprint)
}

/** A plugin file's path in a URL: each segment encoded, the slashes kept. */
export function pluginFilePath(id: string, path: string): string {
  return [id, ...path.split('/')].map(encodeURIComponent).join('/')
}

async function invoke(command: string, args?: Record<string, unknown>): Promise<unknown> {
  const core = await import('@tauri-apps/api/core')
  return core.invoke(command, args)
}

/**
 * The Tauri APIs, loaded on demand. Used by main.ts behind the desktop mode
 * literal only, so the web bundle never holds them.
 */
export const tauriPlugins: PluginsNative = {
  async list() {
    const answer = await invoke(pluginsCommands.list)
    if (!Array.isArray(answer) || !answer.every(isPluginEntry))
      throw new Error('unexpected answer of plugins_list')
    return answer
  },
  async approve(id, fingerprint) {
    const answer = await invoke(pluginsCommands.approve, { id, fingerprint })
    if (!isPluginEntry(answer)) throw new Error('unexpected answer of plugins_approve')
    return answer
  },
  async revoke(id) {
    await invoke(pluginsCommands.revoke, { id })
  },
  async openDir() {
    await invoke(pluginsCommands.openDir)
  },
  async url(id, path) {
    // The base only: `convertFileSrc` encodes slashes too, and a module's
    // relative imports must resolve inside its plugin's folder.
    const { convertFileSrc } = await import('@tauri-apps/api/core')
    return `${convertFileSrc('', USER_FILES_SCHEME)}plugins/${pluginFilePath(id, path)}`
  },
}
