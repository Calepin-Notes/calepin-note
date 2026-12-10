const base64Pattern = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/

/**
 * Whether a string is canonical base64 (standard alphabet, padded, no
 * whitespace). `Buffer.from(value, 'base64')` alone would silently skip
 * invalid characters and return garbage.
 */
export function isBase64(value: string): boolean {
  return base64Pattern.test(value)
}

/** Length of the base64 text of `bytes` bytes. */
export function base64Length(bytes: number): number {
  return Math.ceil(bytes / 3) * 4
}
