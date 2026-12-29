import { useNoticesStore, type Notice } from '@/stores/notices'

/** The notice on screen for `key` (`copy`, `trash`, `export`…), if any. */
export function noticeOf(key: string): Notice | undefined {
  return useNoticesStore().notices.find((notice) => notice.key === key)
}
