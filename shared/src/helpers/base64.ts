const foreignCharacter = /[^A-Za-z0-9+/]/
const padding = /={1,2}$/

/**
 * Whether a string is canonical base64 (standard alphabet, padded, no
 * whitespace). `Buffer.from(value, 'base64')` alone would silently skip
 * invalid characters and return garbage. No pattern over the whole text: a
 * repeated group overflows the stack on a file of a few megabytes.
 */
export function isBase64(value: string): boolean {
  return (
    value.length % 4 === 0 &&
    !foreignCharacter.test(value.slice(-4).replace(padding, '')) &&
    !foreignCharacter.test(value.slice(0, -4))
  )
}

/** Length of the base64 text of `bytes` bytes. */
export function base64Length(bytes: number): number {
  return Math.ceil(bytes / 3) * 4
}
