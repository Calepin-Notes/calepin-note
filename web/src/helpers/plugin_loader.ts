import { isPluginModule, pluginApiFor, type PluginApiSource } from '@/plugins/api'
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

/**
 * What became of a plugin that was to run: `timeout` when its start took
 * too long (the next ones did not wait), `stylesFailed` when it runs but
 * its style sheet did not load.
 */
export type PluginRunState =
  | { kind: 'running' }
  | { kind: 'stylesFailed' }
  | { kind: 'timeout' }
  | { kind: 'failed'; message: string | null }

/** How long the next plugins and init.js wait for a plugin to start. */
export const pluginStartTimeoutMs = 10_000

/** What running plugins needs: effects injected so that tests run them without Tauri. */
export interface PluginRunContext {
  native: PluginsNative
  importer: ModuleImporter
  doc: StyleTarget
  /** What the plugins' API is built from (the plugin registry, CodeMirror). */
  api: PluginApiSource
  /** Called when a plugin's style sheet does not load, maybe after its start. */
  onStylesFailed?: (id: string) => void
}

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
  manifest: PluginManifest,
  context: PluginRunContext
): Promise<PluginRunState> {
  const { native, importer, doc, api, onStylesFailed } = context
  try {
    if (manifest.styles) {
      // Not awaited: a sheet loads on its own, the start goes on.
      void linkStyleSheet(
        doc,
        await native.url(manifest.id, manifest.styles),
        pluginStylesAttribute,
        manifest.id
      ).then((loaded) => {
        if (!loaded) onStylesFailed?.(manifest.id)
      })
    }
    const module = await importer(await native.url(manifest.id, manifest.main))
    const activate = isPluginModule(module) ? module.default : undefined
    if (typeof activate === 'function') await activate(await pluginApiFor(manifest, api))
    return { kind: 'running' }
  } catch (error) {
    // eslint-disable-next-line no-console -- a plugin's own code: its error, with its stack, belongs in the console
    console.error(`plugin ${manifest.id} failed`, error)
    return { kind: 'failed', message: userFileErrorMessage(error) }
  }
}

/** `run`, or `late` once `ms` passed without it settling. */
export async function withinTime<T>(run: Promise<T>, ms: number, late: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const tooLate = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(late), ms)
  })
  try {
    return await Promise.race([run, tooLate])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Runs every plugin that may run, in order; their states by id. A plugin
 * whose start does not end in `timeoutMs` is left to finish on its own:
 * the next ones (and init.js) do not wait for it.
 */
export async function loadPlugins(
  entries: readonly PluginEntry[],
  context: PluginRunContext,
  timeoutMs = pluginStartTimeoutMs
): Promise<Record<string, PluginRunState>> {
  const states: Record<string, PluginRunState> = {}
  // One after the other: a plugin may count on those before it.
  for (const manifest of runnablePlugins(entries)) {
    states[manifest.id] = await withinTime(runPlugin(manifest, context), timeoutMs, {
      kind: 'timeout',
    } as const)
  }
  return states
}
