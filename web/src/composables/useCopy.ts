import { i18n } from '@/i18n'
import { useNoticesStore } from '@/stores/notices'

/** How long the « copied » notice stays (ms). */
export const copyNoticeMs = 2000

/** What was copied: names the notice (`app.copy.<kind>`). */
export type CopyKind = 'id' | 'secret' | 'command' | 'setupKey' | 'recoveryCodes' | 'link' | 'rule'

function show(result: CopyKind | 'failed'): void {
  useNoticesStore().show({
    key: 'copy',
    text: i18n.global.t(`app.copy.${result}`),
    duration: copyNoticeMs,
  })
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
  }
}
