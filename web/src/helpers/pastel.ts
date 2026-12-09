import { pastelTokens, type PastelToken } from '@calepin/shared/brand'

/** Stable pastel of an id, shared with the server (`@calepin/shared`). */
export { pastelForId } from '@calepin/shared'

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
