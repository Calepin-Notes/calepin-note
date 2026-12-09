/**
 * Named CSS Custom Highlights shared by every rendered note of the page
 * (SPEC §8.3, §8.5). A name is global to the document while several
 * previews can be mounted at once (the open note, the template picker's):
 * each owner keeps its own ranges and the name shows them all, so one
 * preview never clears or deletes another's marks.
 */
const owned = new Map<string, Map<symbol, readonly Range[]>>()

const highlights = () => (typeof CSS !== 'undefined' && 'highlights' in CSS ? CSS.highlights : null)

function repaint(name: string): void {
  const registry = highlights()
  if (!registry) return
  const ranges = [...(owned.get(name)?.values() ?? [])].flat()
  if (ranges.length === 0) registry.delete(name)
  else registry.set(name, new Highlight(...ranges))
}

/** Sets the ranges an owner marks under a highlight name (none removes its share). */
export function setHighlight(name: string, owner: symbol, ranges: readonly Range[]): void {
  const byOwner = owned.get(name) ?? new Map<symbol, readonly Range[]>()
  if (ranges.length === 0) byOwner.delete(owner)
  else byOwner.set(owner, ranges)
  owned.set(name, byOwner)
  repaint(name)
}

/** Removes every range of an owner (its preview is unmounted). */
export function releaseHighlights(owner: symbol): void {
  const names = [...owned].filter(([, byOwner]) => byOwner.delete(owner)).map(([name]) => name)
  names.map(repaint)
}
