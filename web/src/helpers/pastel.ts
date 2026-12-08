import { pastelTokens, type PastelToken } from '@calepin/shared/brand'

/**
 * Stable pastel for an entity without a stored color (notebooks): the same
 * id always gets the same pastel, on every device.
 */
export function pastelForId(id: string): PastelToken {
  const hash = [...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7)
  return pastelTokens[hash % pastelTokens.length] ?? 'mint'
}

export function isPastel(value: unknown): value is PastelToken {
  return typeof value === 'string' && (pastelTokens as readonly string[]).includes(value)
}

/**
 * Background utility class of a pastel token (listed so Tailwind keeps them).
 */
export const pastelBackground: Record<PastelToken, string> = {
  mint: 'bg-mint',
  lavender: 'bg-lavender',
  rose: 'bg-rose',
  sun: 'bg-sun',
}

/**
 * Background class of a stored color, falling back to mint for unknown values.
 */
export function pastelClass(color: string | null): string {
  return pastelBackground[isPastel(color) ? color : 'mint']
}
