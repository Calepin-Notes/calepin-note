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

/** Time between two looks at the progress: a quick export shows none, a screen reader is not flooded. */
export const progressEveryMs = 1000

/** Exports (SPEC §7, §8.8): one at a time, and a notice of the outcome of the last one. */
export const useExportsStore = defineStore('exports', () => {
  const notices = useNoticesStore()
  const busy = ref(false)
  /** When the progress was last said (or the export began), and whether it was. */
  let lastProgress = 0
  let progressShown = false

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

  /** Tells how far a long export is (issue #22). Closed by the user, it does not come back. */
  function advance(done: number, total: number): void {
    const now = Date.now()
    if (now - lastProgress < progressEveryMs) return
    lastProgress = now
    const text = i18n.global.t('export.progress', { done, total })
    if (progressShown) notices.update('export', text)
    else notices.show({ key: 'export', text, duration: null })
    progressShown = true
  }

  /**
   * Runs one export (`task` resolves to what was downloaded, or
   * `null` when there was nothing to export). Ignored while another runs;
   * a failure is shown, never thrown away silently.
   */
  async function run(task: () => Promise<ExportOutcome | null>): Promise<void> {
    if (busy.value) return
    busy.value = true
    lastProgress = Date.now()
    progressShown = false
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

  return { busy, run, advance }
})
