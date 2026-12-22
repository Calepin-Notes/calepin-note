import { readonly, ref } from 'vue'

/** How long the « copied » notice stays (ms). */
export const copyNoticeMs = 2000

/** What was copied: names the notice (`app.copy.<kind>`). */
export type CopyKind = 'id' | 'secret' | 'command' | 'setupKey' | 'recoveryCodes' | 'link' | 'rule'

export type CopyNotice = CopyKind | 'failed'

/** The last copy, shared by every copy action and the app's notice. */
const notice = ref<CopyNotice | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null

function show(next: CopyNotice): void {
  notice.value = next
  if (timer !== null) clearTimeout(timer)
  timer = setTimeout(() => (notice.value = null), copyNoticeMs)
}

/**
 * Copies text to the clipboard and announces the result: ids of notes,
 * notebooks and tags (SPEC §8.7, agents take ids), a new MCP token and its
 * connection command, the public link of a note.
 */
export function useCopy() {
  async function copy(text: string, kind: CopyKind): Promise<void> {
    try {
      if (!navigator.clipboard) throw new Error('no clipboard')
      await navigator.clipboard.writeText(text)
      show(kind)
    } catch {
      show('failed')
    }
  }
  return {
    copy,
    copyId: (id: string) => copy(id, 'id'),
    notice: readonly(notice),
  }
}
