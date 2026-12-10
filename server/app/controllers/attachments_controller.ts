import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { syncClientHeader } from '@calepin/shared'
import AttachmentService from '#services/attachment_service'
import AttachmentTransformer from '#transformers/attachment_transformer'
import { attachmentUploadValidator } from '#validators/attachments'
import { readAttachmentHeaders } from '#helpers/attachment_headers'
import { etagOf, matchesEtag } from '#helpers/etag'
import { mediaType, parseContentLength } from '#helpers/request_body'
import { syncClientOrigin } from '#helpers/realtime'

/**
 * Attachment files (SPEC §5, phase 9). The upload body is the raw file; its
 * metadata travels in headers. Route params are UUIDs (route matchers).
 */
@inject()
export default class AttachmentsController {
  constructor(private attachments: AttachmentService) {}

  async store({ auth, params, request, response, serialize }: HttpContext) {
    const meta = await request.validateUsing(attachmentUploadValidator, {
      data: readAttachmentHeaders((name) => request.header(name)),
    })
    const { attachment, created } = await this.attachments.store(auth.getUserOrFail(), {
      id: params.id,
      noteId: meta.note_id,
      filename: meta.filename,
      sha256: meta.sha256,
      mimeType: mediaType(request.header('content-type')),
      stream: request.request,
      contentLength: parseContentLength(request.header('content-length')),
      origin: syncClientOrigin(request.header(syncClientHeader)),
    })
    response.status(created ? 201 : 200)
    return serialize.withoutWrapping(AttachmentTransformer.transform(attachment))
  }

  async show({ auth, params, request, response }: HttpContext) {
    const { attachment, bytes } = await this.attachments.read(auth.getUserOrFail(), params.id)
    const etag = etagOf(attachment.sha256)
    response.header('Content-Type', attachment.mimeType)
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('Cache-Control', 'private, no-cache')
    response.header('ETag', etag)
    response.header('Content-Disposition', 'inline')
    response.header('Content-Security-Policy', "default-src 'none'; sandbox")
    response.header('Vary', 'Cookie')
    if (matchesEtag(request.header('if-none-match'), etag)) return response.status(304).send('')
    return response.send(bytes)
  }

  async destroy({ auth, params, request, response }: HttpContext) {
    const origin = syncClientOrigin(request.header(syncClientHeader))
    await this.attachments.remove(auth.getUserOrFail(), params.id, origin)
    return response.noContent()
  }
}
