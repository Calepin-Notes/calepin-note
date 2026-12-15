import { ApiError, errorMessageKey } from '@/api/errors'

/**
 * i18n key of the message shown when the full account export fails: its
 * own for the hourly limit (429), the common messages otherwise.
 */
export function serverExportErrorKey(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) return 'export.server.tooMany'
  return errorMessageKey(error)
}
