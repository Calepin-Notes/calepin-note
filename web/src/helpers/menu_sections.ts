export interface MenuSection<T> {
  /** Name shown above the items; `null` for items outside any group. */
  label: string | null
  items: readonly T[]
}

/** Splits the items of a menu into runs of neighbours that share the same `group`. */
export function menuSections<T extends { group?: string }>(items: readonly T[]): MenuSection<T>[] {
  return items.reduce<MenuSection<T>[]>((sections, item) => {
    const label = item.group ?? null
    const last = sections.at(-1)
    return last?.label === label
      ? [...sections.slice(0, -1), { label, items: [...last.items, item] }]
      : [...sections, { label, items: [item] }]
  }, [])
}
