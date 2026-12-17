import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import type { UserFilesNative } from '@/helpers/desktop_user_files'
import { parseUserFilesEnabled, userFilesSettingName, type UserFileState } from '@/helpers/user_files'
import { loadUserFiles, type ModuleImporter } from '@/helpers/user_files_loader'
import { useStoredRef } from '@/composables/useStoredRef'
import { loadPluginCodeMirror } from '@/plugins/codemirror'
import { usePluginRegistryStore } from './plugin_registry'

const off: UserFileState = { kind: 'off' }
const pending: UserFileState = { kind: 'pending' }

/**
 * The user's own `init.js` and `styles.css` (SPEC §8.10, issue #209): the
 * switch (on this device, off by default), what became of each file at
 * startup and their folder. They are read once, at startup: a change of the
 * switch applies after a reload. Unavailable on the web (nothing started).
 */
export const useUserFilesStore = defineStore('userFiles', () => {
  const registry = usePluginRegistryStore()
  const enabled = useStoredRef(userFilesSettingName, parseUserFilesEnabled)
  /** The switch as it was when the app started: what the files' states tell. */
  const enabledAtStart = ref(enabled.value)
  const native = shallowRef<UserFilesNative | null>(null)
  const dir = ref<string | null>(null)
  const styles = ref<UserFileState>(off)
  const init = ref<UserFileState>(off)

  const available = computed(() => native.value !== null)
  const reloadNeeded = computed(() => enabled.value !== enabledAtStart.value)

  /**
   * Called once by main.ts after the mount; `stylesLoaded` is the sheet it
   * added before (`null` when the switch is off).
   */
  async function start(
    side: UserFilesNative,
    stylesLoaded: Promise<boolean> | null,
    importer: ModuleImporter
  ): Promise<void> {
    native.value = side
    if (!stylesLoaded) {
      dir.value = (await side.info()).dir
      return
    }
    styles.value = pending
    init.value = pending
    try {
      const result = await loadUserFiles(side, stylesLoaded, {
        importer,
        api: { host: registry.host, codemirror: loadPluginCodeMirror },
      })
      dir.value = result.dir
      styles.value = result.styles
      init.value = result.init
    } catch {
      // The native side could not tell which files are there: none ran.
      styles.value = { kind: 'failed', message: null }
      init.value = { kind: 'failed', message: null }
    }
  }

  async function openDir(): Promise<void> {
    await native.value?.openDir()
  }

  return { enabled, available, reloadNeeded, dir, styles, init, start, openDir }
})
