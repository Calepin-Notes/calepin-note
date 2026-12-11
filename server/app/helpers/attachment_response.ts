import type { HttpContext } from '@adonisjs/core/http'
import type Attachment from '#models/attachment'
import type { AttachmentFile } from '#types/attachments'
import { etagOf, matchesEtag } from '#helpers/etag'

/**
 * Headers of every answer that carries an attachment's bytes, whoever asks
 * (the owner's apps or a public link): the stored type and nothing sniffed,
 * shown inline but unable to run or load anything, and the file's hash as
 * `ETag`. The cache policy is the caller's: it depends on who may read.
 */
export function attachmentDownloadHeaders(
  attachment: Pick<Attachment, 'mimeType' | 'sha256'>
): Record<string, string> {
  return {
    'Content-Type': attachment.mimeType,
    'X-Content-Type-Options': 'nosniff',
    'ETag': etagOf(attachment.sha256),
    'Content-Disposition': 'inline',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  }
}

/**
 * Sends an attachment: the download headers, then the bytes, or 304 without
 * a body when `If-None-Match` carries the file's `ETag`. Call it once the
 * caller's right to read the file is established, never before. Not unit
 * tested on its own (it only drives the response): the functional tests of
 * both download routes cover it.
 */
export function sendAttachment(
  { request, response }: Pick<HttpContext, 'request' | 'response'>,
  file: AttachmentFile
) {
  const headers = attachmentDownloadHeaders(file.attachment)
  Object.entries(headers).forEach(([name, value]) => response.header(name, value))
  if (matchesEtag(request.header('if-none-match'), headers.ETag)) {
    return response.status(304).send('')
  }
  return response.send(file.bytes)
}
