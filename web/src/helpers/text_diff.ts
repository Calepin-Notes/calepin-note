/** One replacement turning a text into another. */
export interface TextChange {
  from: number
  to: number
  insert: string
}

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff

function commonPrefix(before: string, after: string): number {
  const limit = Math.min(before.length, after.length)
  let index = 0
  while (index < limit && before.charCodeAt(index) === after.charCodeAt(index)) index += 1
  // Never cut an emoji (a surrogate pair) in two.
  return index > 0 && isHighSurrogate(before.charCodeAt(index - 1)) ? index - 1 : index
}

function commonSuffix(before: string, after: string, prefix: number): number {
  const limit = Math.min(before.length, after.length) - prefix
  let length = 0
  while (length < limit && before.charCodeAt(before.length - 1 - length) === after.charCodeAt(after.length - 1 - length)) {
    length += 1
  }
  return length > 0 && isLowSurrogate(before.charCodeAt(before.length - length)) ? length - 1 : length
}

/**
 * The smallest single replacement from `before` to `after` (common start
 * and end kept), or `null` when they are equal. Applying only that keeps
 * the cursor and the rest of the editor's state where they were.
 */
export function minimalChange(before: string, after: string): TextChange | null {
  if (before === after) return null
  const prefix = commonPrefix(before, after)
  const suffix = commonSuffix(before, after, prefix)
  return { from: prefix, to: before.length - suffix, insert: after.slice(prefix, after.length - suffix) }
}
