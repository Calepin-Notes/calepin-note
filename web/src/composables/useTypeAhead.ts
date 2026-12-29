import { isTypedCharacter, typeAheadDelay, typeAheadIndex, type TypedKey } from '@/helpers/type_ahead'

/**
 * Type-ahead of a tree or a list: keeps the characters typed so far, forgotten
 * after `typeAheadDelay` ms without one. Returns the index of the name to
 * focus, or `null` when the key types nothing or no name starts that way.
 */
export function useTypeAhead(now: () => number = () => Date.now()) {
  let typed = ''
  let lastAt = 0

  return function onType(event: TypedKey, names: readonly string[], current: number): number | null {
    if (!isTypedCharacter(event)) return null
    const time = now()
    typed = time - lastAt > typeAheadDelay ? event.key : typed + event.key
    lastAt = time
    return typeAheadIndex(names, current, typed)
  }
}
