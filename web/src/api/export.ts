import { accountArchiveName } from '@calepin/shared'
import { ApiError, toApiError } from '@/api/errors'
import { httpFetch } from '@/api/transport'
import { dispositionFileName } from '@/helpers/export_files'

/** The full account export as received: the ZIP and the name to save it under. */
export interface AccountArchiveDownload {
  blob: Blob
  fileName: string
}

/**
 * The full account export built by the server (SPEC §8.8, §9
 * `GET /api/export`): unlike « Exporter tout », it needs the network, and
 * carries the attachment files and `account.json`.
 */
export const exportApi = {
  async account(now: Date = new Date()): Promise<AccountArchiveDownload> {
    let response: Response
    try {
      // Accept JSON: errors (401, 429) answer `{ message, code }`; the ZIP comes whatever the header.
      // Through the transport: in the desktop app the ZIP comes back through the native client.
      response = await httpFetch('/api/export', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      })
    } catch {
      throw new ApiError(0, 'E_NETWORK')
    }
    if (!response.ok) throw toApiError(response.status, await response.json().catch(() => null))
    const fileName = dispositionFileName(response.headers.get('Content-Disposition'))
    return { blob: await response.blob(), fileName: fileName ?? accountArchiveName(now) }
  },
}
