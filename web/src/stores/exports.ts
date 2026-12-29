import { ref } from 'vue'
import { defineStore } from 'pinia'
import { i18n } from '@/i18n'
import { useNoticesStore } from './notices'

/** What an export downloaded. */
export interface ExportOutcome {
  fileName: string
  /** Images whose file could not be added to the archive. */
  missingImages?: number
}

/** Exports (SPEC §7, §8.8): one at a time, and a notice of the outcome of the last one. */
export const useExportsStore = defineStore('exports', () => {
  const notices = useNoticesStore()
  const busy = ref(false)

  /**
   * A failure stays until closed, with the library's own (English) reason
   * folded under it. Images left out of an archive are said until closed
   * too, so that it is not taken for a full copy.
   */
  function fail(detail?: string): void {
    const text = i18n.global.t('export.failure')
    notices.show({ key: 'export', text, tone: 'error', duration: null, ...(detail && { detail }) })
  }

  function succeed({ fileName, missingImages = 0 }: ExportOutcome): void {
    if (missingImages > 0) {
      const text = i18n.global.t('export.missingImages', { count: missingImages }, missingImages)
      notices.show({ key: 'export', text, duration: null })
    } else {
      notices.show({ key: 'export', text: i18n.global.t('export.success', { fileName }) })
    }
  }

  /**
   * Runs one export (`task` resolves to what was downloaded, or
   * `null` when there was nothing to export). Ignored while another runs;
   * a failure is shown, never thrown away silently.
   */
  async function run(task: () => Promise<ExportOutcome | null>): Promise<void> {
    if (busy.value) return
    busy.value = true
    notices.dismiss('export')
    try {
      const outcome = await task()
      if (outcome === null) fail()
      else succeed(outcome)
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error))
    } finally {
      busy.value = false
    }
  }

  return { busy, run }
})
