import { StateEffect, type StateEffectType, type Transaction } from '@codemirror/state'

/**
 * Items of the text whose answer comes later (the place of a dropped image,
 * a pasted address waiting for its title): they follow the edits made
 * meanwhile. This holds what those features share; each keeps the list in a
 * state field of its own and calls `update` from it.
 */
export interface TrackedItem {
  id: number
}

export interface ItemTracking<T extends TrackedItem> {
  add: StateEffectType<T>
  patch: StateEffectType<TrackedItem & Partial<T>>
  remove: StateEffectType<number>
  /** A new id, unique among the items of this tracking. */
  nextId: () => number
  /** The items after a transaction; the same list when it changes nothing. */
  update: (items: readonly T[], transaction: Transaction) => readonly T[]
}

/**
 * @param follow the item moved along with a change of the text; `null` when
 * the change makes it something else, which is no longer tracked.
 */
export function trackItems<T extends TrackedItem>(
  follow: (item: T, transaction: Transaction) => T | null
): ItemTracking<T> {
  const add = StateEffect.define<T>()
  const patch = StateEffect.define<TrackedItem & Partial<T>>()
  const remove = StateEffect.define<number>()
  let lastId = 0

  function update(items: readonly T[], transaction: Transaction): readonly T[] {
    const moved =
      transaction.docChanged && items.length > 0
        ? items.flatMap((item) => follow(item, transaction) ?? [])
        : items
    // Effects speak of the text after the change.
    return transaction.effects.reduce<readonly T[]>((current, effect) => {
      if (effect.is(add)) return [...current, effect.value]
      if (effect.is(remove)) return current.filter((item) => item.id !== effect.value)
      if (!effect.is(patch)) return current
      return current.map((item) => (item.id === effect.value.id ? { ...item, ...effect.value } : item))
    }, moved)
  }

  return { add, patch, remove, nextId: () => (lastId += 1), update }
}
