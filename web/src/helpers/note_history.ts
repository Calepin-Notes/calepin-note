/**
 * Back and forward between opened notes, like a browser (SPEC §8.1,
 * editor header).
 */
export interface NoteHistory {
  entries: string[]
  index: number
}

export const emptyHistory: NoteHistory = { entries: [], index: -1 }

const maxEntries = 100

/** Records a newly opened note, dropping the forward entries. */
export function visit(history: NoteHistory, id: string): NoteHistory {
  if (history.entries[history.index] === id) return history
  const entries = [...history.entries.slice(0, history.index + 1), id].slice(-maxEntries)
  return { entries, index: entries.length - 1 }
}

/**
 * Moves back (-1) or forward (+1), skipping notes that no longer exist.
 * Returns the history unchanged when there is nowhere to go.
 */
export function step(history: NoteHistory, delta: -1 | 1, exists: (id: string) => boolean): NoteHistory {
  let index = history.index + delta
  while (index >= 0 && index < history.entries.length && !exists(history.entries[index] ?? '')) index += delta
  const inRange = index >= 0 && index < history.entries.length
  return inRange ? { ...history, index } : history
}

export function currentEntry(history: NoteHistory): string | null {
  return history.entries[history.index] ?? null
}

export function canStep(history: NoteHistory, delta: -1 | 1, exists: (id: string) => boolean): boolean {
  return step(history, delta, exists) !== history
}
