import { entityFieldLimits } from '@calepin/shared'

/**
 * Field limits of synced entities (`entityFieldLimits`, the server's
 * `maxLength`, counted in UTF-16 code units like `String.length`). Values
 * are clamped before they are stored, so a push is never refused for a
 * length the UI let through.
 */
export const fieldLimits = entityFieldLimits

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff
}

/** `value` cut to `max` code units, never splitting a surrogate pair. */
export function clampText(value: string, max: number): string {
  if (value.length <= max) return value
  const cut = isHighSurrogate(value.charCodeAt(max - 1)) ? max - 1 : max
  return value.slice(0, Math.max(0, cut))
}

/**
 * Title built around `title` by `format` (a conflict copy, a duplicate),
 * with `title` shortened so that the whole stays within `max`.
 */
export function fitCopyTitle(
  title: string,
  format: (title: string) => string,
  max: number = entityFieldLimits.title
): string {
  const full = format(title)
  if (full.length <= max) return full
  const room = Math.max(0, title.length - (full.length - max))
  return clampText(format(clampText(title, room)), max)
}

/** Notebook name as stored: trimmed and within its limit. */
export function cleanNotebookName(name: string): string {
  return clampText(name.trim(), entityFieldLimits.notebookName).trim()
}

interface NoteTextFields {
  title?: string
  body?: string
}

/** Note (or template) title and body changes clamped to their limits; other fields untouched. */
export function limitNoteText<T extends NoteTextFields>(changes: T): T {
  const limited = { ...changes }
  if (limited.title !== undefined) limited.title = clampText(limited.title, entityFieldLimits.title)
  if (limited.body !== undefined) limited.body = clampText(limited.body, entityFieldLimits.body)
  return limited
}
