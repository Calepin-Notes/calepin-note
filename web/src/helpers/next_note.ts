/**
 * The note to open once `removed` notes leave a list: the open note itself
 * when it stays, else the one below it, else the one above; `null` when
 * none is left, or when the open note was not in the list.
 */
export function noteAfterRemoval(
  ids: readonly string[],
  removed: ReadonlySet<string>,
  openId: string | null
): string | null {
  if (openId === null || !removed.has(openId)) return openId
  const index = ids.indexOf(openId)
  if (index < 0) return null
  const stays = (id: string) => !removed.has(id)
  return ids.slice(index).find(stays) ?? ids.slice(0, index).findLast(stays) ?? null
}
