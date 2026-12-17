import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { pluginApproveFailure, type PluginEntry, type PluginsNative } from '@/helpers/desktop_plugins'
import { loadPlugins, type PluginRunState } from '@/helpers/plugin_loader'
import { approvedIds, pluginKey } from '@/helpers/plugin_settings'
import type { ModuleImporter, StyleTarget } from '@/helpers/user_files_loader'
import { loadPluginCodeMirror } from '@/plugins/codemirror'
import { usePluginRegistryStore } from './plugin_registry'

/**
 * Local plugins of the desktop app (SPEC §8.10, issue #210): those found,
 * what became of each at startup, and the approvals the settings change.
 * Approving or turning one off applies after a reload: plugins only run at
 * startup. Unavailable on the web (nothing started).
 */
export const usePluginsStore = defineStore('plugins', () => {
  const registry = usePluginRegistryStore()
  const native = shallowRef<PluginsNative | null>(null)
  const entries = ref<PluginEntry[]>([])
  const started = ref<Record<string, PluginRunState>>({})
  /** Plugins whose style sheet did not load (known maybe after their start). */
  const stylesFailed = ref<string[]>([])
  const listFailed = ref(false)
  /** The plugins approved when the app started: what ran. */
  const approvedAtStart = ref('')

  const available = computed(() => native.value !== null)
  const runs = computed<Record<string, PluginRunState>>(() =>
    Object.fromEntries(
      Object.entries(started.value).map(([id, run]) => [
        id,
        run.kind === 'running' && stylesFailed.value.includes(id) ? { kind: 'stylesFailed' } : run,
      ])
    )
  )
  const reloadNeeded = computed(() => approvedIds(entries.value) !== approvedAtStart.value)

  async function list(side: PluginsNative): Promise<void> {
    try {
      entries.value = await side.list()
      listFailed.value = false
    } catch {
      listFailed.value = true
    }
  }

  /** Called once by main.ts after the mount: lists the plugins and runs those approved. */
  async function start(
    side: PluginsNative,
    importer: ModuleImporter,
    doc: StyleTarget,
    options: { timeoutMs?: number } = {}
  ): Promise<void> {
    native.value = side
    await list(side)
    approvedAtStart.value = approvedIds(entries.value)
    const context = {
      native: side,
      importer,
      doc,
      api: { host: registry.host, codemirror: loadPluginCodeMirror },
      onStylesFailed: (id: string) => {
        stylesFailed.value = [...stylesFailed.value, id]
      },
    }
    started.value = await loadPlugins(entries.value, context, options.timeoutMs)
  }

  /** Lists the plugins again (the user changed the folder). */
  async function refresh(): Promise<void> {
    if (native.value) await list(native.value)
  }

  function replace(entry: PluginEntry): void {
    const key = pluginKey(entry)
    entries.value = entries.value.map((current) => (pluginKey(current) === key ? entry : current))
  }

  /**
   * Approves a plugin with the fingerprint the user saw. Refused (its files
   * changed meanwhile…): the list is read again and the failure code thrown.
   */
  async function approve(id: string, fingerprint: string): Promise<void> {
    if (!native.value) return
    try {
      replace(await native.value.approve(id, fingerprint))
    } catch (error) {
      await refresh()
      throw pluginApproveFailure(error)
    }
  }

  async function revoke(id: string): Promise<void> {
    if (!native.value) return
    await native.value.revoke(id)
    await refresh()
  }

  async function openDir(): Promise<void> {
    await native.value?.openDir()
  }

  return { entries, runs, listFailed, available, reloadNeeded, start, refresh, approve, revoke, openDir }
})
