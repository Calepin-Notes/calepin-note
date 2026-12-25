import { codeSegments } from './import_text'

/**
 * Attachment links of exported notes (issue #70): `attachment:<id>` only
 * means something inside the app, so an archive points to its own files.
 */

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

/**
 * Target of an image or a link (`](attachment:<id>`), or of a reference
 * definition (`[photo]: attachment:<id>`), with or without `<`.
 */
const attachmentTarget = new RegExp(
  `(\\]\\([ \\t]*<?|^ {0,3}\\[[^\\]\\n]+\\]:[ \\t]*<?)attachment:(${uuid})(?![0-9a-z-])`,
  'gim'
)

/** Ids of the attachments a body links to, without duplicates; code is not read. */
export function attachmentIds(body: string): string[] {
  const ids = codeSegments(body)
    .filter((segment) => !segment.code)
    .flatMap((segment) => [...segment.text.matchAll(attachmentTarget)])
    .map((match) => (match[2] ?? '').toLowerCase())
  return [...new Set(ids)]
}

/** Percent-encoded path; parentheses too, which would close a Markdown link. */
function encodedPath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment).replaceAll('(', '%28').replaceAll(')', '%29'))
    .join('/')
}

/** Link from a file of the archive to another one, both given from its root. */
export function relativeLink(fromFile: string, toFile: string): string {
  return '../'.repeat(fromFile.split('/').length - 1) + encodedPath(toFile)
}

/**
 * Body of the note stored at `notePath`, linking to the files of the
 * archive (`paths`, by attachment id). A link without a file, and anything
 * written as code, stays as it is.
 */
export function withArchivedAttachments(
  body: string,
  notePath: string,
  paths: ReadonlyMap<string, string>
): string {
  return codeSegments(body)
    .map(({ text, code }) =>
      code
        ? text
        : text.replace(attachmentTarget, (match: string, before: string, id: string) => {
            const path = paths.get(id.toLowerCase())
            return path === undefined ? match : before + relativeLink(notePath, path)
          })
    )
    .join('')
}
