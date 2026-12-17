/**
 * The API a local plugin of the desktop app gets (SPEC §8.10): its entry
 * module's default export is called once at startup with it,
 * `export default function activate(api) { … }` (it may be async). Issue
 * #210 gives the plugin's own identity; #211 adds what a plugin may extend
 * (commands, palette, editor, Markdown rendering, interface) to the same
 * object.
 */

export interface PluginInfo {
  readonly id: string
  readonly name: string
  readonly version: string
}

export interface PluginApi {
  readonly plugin: PluginInfo
}

/** What a plugin's entry module exports. */
export interface PluginModule {
  default?: unknown
}

/** The API handed to one plugin. */
export function createPluginApi(info: PluginInfo): PluginApi {
  const plugin = Object.freeze({ id: info.id, name: info.name, version: info.version })
  return Object.freeze({ plugin })
}

/** Whether an imported module is an object a default export can be read from. */
export function isPluginModule(value: unknown): value is PluginModule {
  return typeof value === 'object' && value !== null
}
