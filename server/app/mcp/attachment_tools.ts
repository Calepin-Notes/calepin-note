import * as z from 'zod/v4'
import type { McpServer } from '@modelcontextprotocol/server'
import { base64Length, isBase64, maxAttachmentFilenameLength } from '@calepin/shared'
import { attachmentView } from '#helpers/agent_views'
import { entityId, name } from '#mcp/schemas'
import { maxAgentImageBytes, unusedAttachmentRetentionDays } from '#constants/attachments'
import type { ToolContext } from '#mcp/read_tools'

/** Base64 text of an image of at most `maxBytes` (padding included in its length). */
const fileData = (maxBytes: number) =>
  z
    .string()
    .max(base64Length(maxBytes))
    .refine(isBase64, 'must be standard base64 text, without a data: prefix or line breaks')
    .describe(`The image file, base64-encoded (png, jpeg, webp or gif, at most ${maxBytes} bytes)`)

/** Attachment tools every token sees (SPEC §10). */
export function registerAttachmentReadTools(server: McpServer, context: ToolContext): void {
  const { caller, runner, attachments } = context
  const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true }

  server.registerTool(
    'list_attachments',
    {
      title: 'List the attachments of a note',
      description:
        'Image files attached to a note, with their id, name, type and size. Call read_attachment to see one.',
      inputSchema: z.object({ note_id: entityId('note') }),
      annotations: readOnly,
    },
    ({ note_id }) =>
      runner.run(
        caller,
        { tool: 'list_attachments', action: 'read', writes: false },
        async (trx) => {
          const found = await attachments.list(trx, caller.user.id, note_id)
          return { data: { attachments: found.map(attachmentView) }, noteId: note_id }
        }
      )
  )

  server.registerTool(
    'read_attachment',
    {
      title: 'Read an attachment',
      description: `An attached image, returned as an image next to its metadata. Over ${maxAgentImageBytes} bytes, only the metadata is returned, with image_omitted: true.`,
      inputSchema: z.object({ id: entityId('attachment') }),
      annotations: readOnly,
    },
    ({ id }) =>
      runner.run(caller, { tool: 'read_attachment', action: 'read', writes: false }, async () => {
        const { attachment, bytes } = await attachments.read(caller, id)
        if (bytes.length > maxAgentImageBytes) {
          const reason = `The image is over ${maxAgentImageBytes} bytes, too large to be shown to an agent. The user can open it in the app.`
          return {
            data: { ...attachmentView(attachment), image_omitted: true, reason },
            noteId: attachment.noteId,
          }
        }
        return {
          data: attachmentView(attachment),
          noteId: attachment.noteId,
          images: [{ data: bytes.toString('base64'), mimeType: attachment.mimeType }],
        }
      })
  )
}

/** Attachment tool of `read_write` tokens (SPEC §10). */
export function registerAttachmentWriteTools(server: McpServer, context: ToolContext): void {
  const { caller, runner, attachments, maxAttachmentBytes } = context

  server.registerTool(
    'add_attachment',
    {
      title: 'Attach an image to a note',
      description: `Attaches an image file to a note: pass its base64 data. The type is read from the bytes. Refused over ${maxAttachmentBytes} bytes, or when the account storage is full. Adding the same image twice to a note returns the existing attachment (created: false) and does not change the note. To show it in the note, add ![description](attachment:<id>) to the body (append_to_note): an image that no note shows is deleted after ${unusedAttachmentRetentionDays} days.`,
      inputSchema: z.object({
        note_id: entityId('note'),
        filename: name(maxAttachmentFilenameLength),
        data: fileData(maxAttachmentBytes),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    ({ note_id, filename, data }) =>
      runner.run(caller, { tool: 'add_attachment', action: 'write', writes: true }, async (trx) => {
        const { attachment, created } = await attachments.add(trx, caller, {
          noteId: note_id,
          filename,
          bytes: Buffer.from(data, 'base64'),
        })
        return { data: attachmentView(attachment), noteId: note_id, wrote: created }
      })
  )
}
