import type { PluginEntry, PluginManifest } from './desktop_plugins'
import type { PluginRunState } from './plugin_loader'

/**
 * How Settings › Plugins tells each plugin (SPEC §8.10, issue #210): the
 * native state, refined by what became of it at this startup.
 *
 * - `off`: not approved, or turned off;
 * - `on`: approved since startup (runs after a reload);
 * - `running` / `failed`: approved and run at startup;
 * - `timeout`: its start took too long (the next plugins went on);
 * - `stylesFailed`: runs, but its style sheet did not load;
 * - `changed`: approved, but its files changed since (stays off);
 * - `incompatible`: asks for a newer app; `invalid`: not a plugin.
 */
export type PluginDisplayState =
  'off' | 'on' | 'running' | 'stylesFailed' | 'timeout' | 'failed' | 'changed' | 'incompatible' | 'invalid'

export function pluginDisplayState(entry: PluginEntry, run: PluginRunState | undefined): PluginDisplayState {
  if (entry.state !== 'on' || !run) return entry.state
  return run.kind
}

/** Key of a row: the plugin's id, or the folder of what is not a plugin. */
export function pluginKey(entry: PluginEntry): string {
  return entry.state === 'invalid' ? entry.folder : entry.manifest.id
}

/** The manifest of a row, when the folder is a plugin. */
export function pluginManifest(entry: PluginEntry): PluginManifest | null {
  return entry.state === 'invalid' ? null : entry.manifest
}

/** Whether the switch of a row shows the plugin as on. */
export function isPluginApproved(entry: PluginEntry): boolean {
  return entry.state === 'on'
}

/** Whether a row offers to forget an approval: a changed plugin's, which its switch (off) cannot. */
export function canForgetPlugin(entry: PluginEntry): entry is Extract<PluginEntry, { state: 'changed' }> {
  return entry.state === 'changed'
}

/** Whether a row has a switch: only a plugin the app can run. */
export function canTogglePlugin(entry: PluginEntry): entry is Extract<PluginEntry, { fingerprint: string }> {
  return entry.state === 'off' || entry.state === 'on' || entry.state === 'changed'
}

/** Ids of the plugins that run, sorted: what a reload would change. */
export function approvedIds(entries: readonly PluginEntry[]): string {
  return entries.filter(isPluginApproved).map(pluginKey).sort().join('\n')
}

/**
 * Key (under `settings.plugins.state`) and parameters telling a row's
 * state; `reason` (under `settings.plugins.reason`) fills `{reason}` of an
 * invalid folder.
 */
export interface PluginStateLabel {
  key: string
  params: Record<string, string>
  reason?: string
}

export function pluginStateLabel(entry: PluginEntry, run: PluginRunState | undefined): PluginStateLabel {
  if (entry.state === 'invalid') return { key: 'invalid', params: {}, reason: entry.reason }
  if (entry.state === 'incompatible') {
    return { key: 'incompatible', params: { min: entry.manifest.minAppVersion ?? '', app: entry.appVersion } }
  }
  const state = pluginDisplayState(entry, run)
  if (run?.kind === 'failed' && run.message && state === 'failed') {
    return { key: 'failedWith', params: { message: run.message } }
  }
  return { key: state, params: {} }
}
