import { foldText } from './text_fold'

/**
 * Type-ahead of a tree or a list (WAI-ARIA): typing the start of a name
 * moves the focus to it. Letters typed within a short delay add up.
 */
export const typeAheadDelay = 500

/** The key pressed, with what tells a typed character from a shortcut. */
export interface TypedKey {
  key: string
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  isComposing?: boolean
}

/**
 * Whether a key types a character of a name. A space does not: it already
 * selects the focused item.
 */
export function isTypedCharacter(event: TypedKey): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return false
  return event.key !== ' ' && [...event.key].length === 1
}

/** Index of the first name starting with `prefix` from `start` on, back to the top after the last one. */
function findFrom(names: readonly string[], prefix: string, start: number): number | null {
  const order = names.map((_, step) => (start + step) % names.length)
  return order.find((index) => names[index]?.startsWith(prefix)) ?? null
}

/**
 * Index of the name the typed characters lead to, case and accents ignored.
 * One character goes to the next match, so that repeating it goes through
 * all of them; more characters may stay on the current name, which they
 * narrow down. `null` without a match.
 */
export function typeAheadIndex(names: readonly string[], current: number, typed: string): number | null {
  const folded = names.map(foldText)
  const prefix = foldText(typed)
  const [first = ''] = prefix
  if (!first) return null
  if (prefix === first) return findFrom(folded, first, current + 1)
  const match = findFrom(folded, prefix, Math.max(current, 0))
  if (match !== null) return match
  const repeated = [...prefix].every((character) => character === first)
  return repeated ? findFrom(folded, first, current + 1) : null
}
