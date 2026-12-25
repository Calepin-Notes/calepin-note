import { ref } from 'vue'
import { defineStore } from 'pinia'

/**
 * State of exports (SPEC §7, §8.8): one at a time, and the outcome of the
 * last one, shown next to what started it (the « Exporter tout » button,
 * or the app's notice for the note and notebook menus).
 */
export type ExportScope = 'all' | 'notebook' | 'note'

export interface ExportNotice {
  scope: ExportScope
  outcome: 'success' | 'failure'
  /** Downloaded file, on success. */
  fileName?: string
  /** Images whose file could not be added to the archive, on success. */
  missingImages?: number
  /**
   * Technical reason, on failure: never shown as the message itself, only
   * folded under the translated one (« Détails techniques »).
   */
  detail?: string
}

/** What an export downloaded. */
export type ExportOutcome = Pick<ExportNotice, 'missingImages'> & { fileName: string }

export const useExportsStore = defineStore('exports', () => {
  const busy = ref(false)
  const notice = ref<ExportNotice | null>(null)

  /**
   * Runs one export (`task` resolves to what was downloaded, or
   * `null` when there was nothing to export). Ignored while another runs;
   * a failure is recorded for display, never thrown away silently.
   */
  async function run(scope: ExportScope, task: () => Promise<ExportOutcome | null>): Promise<void> {
    if (busy.value) return
    busy.value = true
    notice.value = null
    try {
      const outcome = await task()
      notice.value =
        outcome === null ? { scope, outcome: 'failure' } : { scope, outcome: 'success', ...outcome }
    } catch (error) {
      notice.value = {
        scope,
        outcome: 'failure',
        detail: error instanceof Error ? error.message : String(error),
      }
    } finally {
      busy.value = false
    }
  }

  function dismiss(): void {
    notice.value = null
  }

  return { busy, notice, run, dismiss }
})
