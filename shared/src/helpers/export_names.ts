/**
 * File and folder names of exported notes and notebooks (SPEC §7, §8.8):
 * valid on Windows, macOS and Linux, and unique within their folder.
 */

/**
 * Name given to an untitled note or an unnamed notebook. A code constant,
 * not UI text: archives made by the client and by the server must name the
 * same note the same way whatever the interface language (the real, empty
 * title stays in the front matter).
 */
export const untitledFileName = 'untitled'

/** Longest name, in UTF-8 bytes, before the extension and a « (n) » suffix. */
export const maxFileNameBytes = 120

const forbiddenChars = /[/\\:*?"<>|]/g
// eslint-disable-next-line no-control-regex -- control characters are what is removed
const controlChars = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g
const reservedWindowsNames = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i

/** Leading dots would hide the file on Unix; trailing dots and spaces are dropped by Windows. */
function trimEdges(name: string): string {
  return name.replace(/^[\s.]+/, '').replace(/[\s.]+$/, '')
}

/** Bytes of one character (code point) in UTF-8. */
export function utf8Size(char: string): number {
  const code = char.codePointAt(0) ?? 0
  if (code < 0x80) return 1
  if (code < 0x800) return 2
  return code < 0x10000 ? 3 : 4
}

/** Cuts to `maxBytes` of UTF-8 without splitting a character. */
export function truncateUtf8(text: string, maxBytes: number): string {
  const kept = Array.from(text).reduce(
    (acc, char) => {
      if (acc.full) return acc
      const bytes = acc.bytes + utf8Size(char)
      return bytes > maxBytes
        ? { ...acc, full: true }
        : { text: acc.text + char, bytes, full: false }
    },
    { text: '', bytes: 0, full: false }
  )
  return kept.text
}

/**
 * Safe file or folder name (without extension) for a title: forbidden
 * characters become « - », control characters and line breaks a space,
 * whitespace is collapsed, edges trimmed, the length capped, Windows
 * device names (`CON`, `LPT1`…) suffixed with « _ ». Empty → `fallback`.
 */
export function safeFileName(name: string, fallback = untitledFileName): string {
  const cleaned = trimEdges(
    name
      .toWellFormed()
      .normalize('NFC')
      .replace(controlChars, ' ')
      .replace(forbiddenChars, '-')
      .replace(/\s+/g, ' ')
  )
  const capped = trimEdges(truncateUtf8(cleaned, maxFileNameBytes))
  if (capped === '') return fallback
  const stem = capped.split('.')[0] ?? capped
  return reservedWindowsNames.test(stem.trim()) ? `${capped}_` : capped
}

/** Comparison key: file systems of Windows and macOS ignore case. */
export function fileNameKey(name: string): string {
  return name.normalize('NFC').toLowerCase()
}

/**
 * Claims `stem` + `extension` in a folder (`taken` holds the keys of the
 * names already used there, folders included), adding « (2) », « (3) »…
 * on a collision. Returns the name and records it in `taken`.
 */
export function claimName(taken: Set<string>, stem: string, extension = ''): string {
  let name = `${stem}${extension}`
  // Loop with an early exit: the number of collisions is not known upfront.
  for (let index = 2; taken.has(fileNameKey(name)); index += 1) {
    name = `${stem} (${index})${extension}`
  }
  taken.add(fileNameKey(name))
  return name
}
