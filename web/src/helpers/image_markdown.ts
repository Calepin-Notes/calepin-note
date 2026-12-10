import { attachmentSizePresets, attachmentUrl, parseImageSizing, type AttachmentSize } from '@calepin/shared'

/** `![alt](attachment:<id>)`, the reference an image gets in a note. */
export function imageMarkdown(id: string, alt: string): string {
  return `![${alt}](${attachmentUrl(id)})`
}

export interface ImageSyntax {
  /** Offsets in the line the image was searched in. */
  from: number
  to: number
  /** Offsets of the alt text (between the brackets). */
  altFrom: number
  altTo: number
  alt: string
  id: string
}

const imagePattern =
  /!\[([^\]\n]*)\]\(attachment:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\)/gi

/** The attachment image of `line` that holds `offset` (its ends included), or null. */
export function imageSyntaxAt(line: string, offset: number): ImageSyntax | null {
  for (const match of line.matchAll(imagePattern)) {
    const from = match.index
    const to = from + match[0].length
    if (offset < from || offset > to) continue
    const alt = match[1] ?? ''
    return { from, to, altFrom: from + 2, altTo: from + 2 + alt.length, alt, id: match[2] ?? '' }
  }
  return null
}

export type ImageSizeChoice = keyof typeof attachmentSizePresets | 'original'

/** Alt text carrying `choice`: `w:320 caption`; « original » drops any sizing. */
export function altWithSize(alt: string, choice: ImageSizeChoice): string {
  const caption = parseImageSizing(alt).alt
  if (choice === 'original') return caption
  const size: AttachmentSize = { width: attachmentSizePresets[choice] }
  return [`w:${size.width}`, caption].filter(Boolean).join(' ')
}

/** The size preset an alt text matches exactly, `original` when it has no sizing, else null. */
export function sizeChoiceOf(alt: string): ImageSizeChoice | null {
  const { size } = parseImageSizing(alt)
  if (size.width === undefined && size.height === undefined) return 'original'
  if (size.height !== undefined) return null
  const match = Object.entries(attachmentSizePresets).find(([, width]) => width === size.width)
  return (match?.[0] as ImageSizeChoice | undefined) ?? null
}

/**
 * Body without the references to an attachment; a line that held nothing
 * else disappears with them.
 */
export function removeImageReferences(body: string, id: string): string {
  const lines = body.split('\n').flatMap((line) => {
    const stripped = line.replace(imagePattern, (match, _alt: string, matchedId: string) =>
      matchedId.toLowerCase() === id.toLowerCase() ? '' : match
    )
    if (stripped === line) return [line]
    return stripped.trim() === '' ? [] : [stripped]
  })
  return lines.join('\n')
}
