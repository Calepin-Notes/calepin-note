/**
 * How the note files of an imported archive are inflated (SPEC §8.8): a
 * window of neighbouring entries at a time, so a large archive is never
 * unpacked whole in memory, and not entry by entry either, which would scan
 * the archive once per file.
 */
export interface SizedEntry {
  path: string
  /** Size once inflated, in bytes. */
  size: number
}

/** Most entries inflated together: one batch of the import. */
export const windowEntries = 200

/** Most bytes inflated together (a single larger entry gets its own window). */
export const windowBytes = 64 * 1024 * 1024

interface Windows {
  done: string[][]
  current: string[]
  bytes: number
}

/** Paths of the entries, in order, grouped into windows within both limits. */
export function inflateWindows(
  entries: readonly SizedEntry[],
  limits: { entries: number; bytes: number } = { entries: windowEntries, bytes: windowBytes }
): string[][] {
  const { done, current } = entries.reduce<Windows>(
    (windows, entry) => {
      const full =
        windows.current.length >= limits.entries ||
        (windows.current.length > 0 && windows.bytes + entry.size > limits.bytes)
      if (!full) return { ...windows, current: [...windows.current, entry.path], bytes: windows.bytes + entry.size }
      return { done: [...windows.done, windows.current], current: [entry.path], bytes: entry.size }
    },
    { done: [], current: [], bytes: 0 }
  )
  return current.length > 0 ? [...done, current] : done
}
