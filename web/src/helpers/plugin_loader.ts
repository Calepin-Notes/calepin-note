import { createPluginApi, isPluginModule } from '@/plugins/api'
import type { PluginEntry, PluginManifest, PluginsNative } from './desktop_plugins'
import { userFileErrorMessage } from './user_files'
import { linkStyleSheet, type ModuleImporter, type StyleTarget } from './user_files_loader'

/**
 * Running the approved local plugins at startup (SPEC §8.10, issue #210):
 * one after the other, in the order the native side lists them (by id).
 * Effects on the document and a dynamic import, injected so that tests run
 * them without Tauri.
 */

/** Marks the `<link>` of a plugin's style sheet (its id as the value). */
export const pluginStylesAttribute = 'data-plugin-styles'

/** What became of a plugin that was to run. */
export type PluginRunState = { kind: 'running' } | { kind: 'failed'; message: string | null }

/** The manifests of the plugins that run: approved, with their files unchanged. */
export function runnablePlugins(entries: readonly PluginEntry[]): PluginManifest[] {
  return entries.flatMap((entry) => (entry.state === 'on' ? [entry.manifest] : []))
}

/**
 * Runs one plugin: links its styles, imports its entry module and calls its
 * default export with its API (awaited when async). What it throws stays
 * here: the other plugins and the app go on.
 */
export async function runPlugin(
  native: PluginsNative,
  manifest: PluginManifest,
  importer: ModuleImporter,
  doc: StyleTarget
): Promise<PluginRunState> {
  try {
    if (manifest.styles) {
      void linkStyleSheet(
        doc,
        await native.url(manifest.id, manifest.styles),
        pluginStylesAttribute,
        manifest.id
      )
    }
    const module = await importer(await native.url(manifest.id, manifest.main))
    const activate = isPluginModule(module) ? module.default : undefined
    if (typeof activate === 'function') await activate(createPluginApi(manifest))
    return { kind: 'running' }
  } catch (error) {
    // eslint-disable-next-line no-console -- a plugin's own code: its error, with its stack, belongs in the console
    console.error(`plugin ${manifest.id} failed`, error)
    return { kind: 'failed', message: userFileErrorMessage(error) }
  }
}

/** Runs every plugin that may run, in order; their states by id. */
export async function loadPlugins(
  native: PluginsNative,
  entries: readonly PluginEntry[],
  importer: ModuleImporter,
  doc: StyleTarget
): Promise<Record<string, PluginRunState>> {
  const states: Record<string, PluginRunState> = {}
  // One after the other: a plugin may count on those before it.
  for (const manifest of runnablePlugins(entries)) {
    states[manifest.id] = await runPlugin(native, manifest, importer, doc)
  }
  return states
}
