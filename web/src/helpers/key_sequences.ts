/**
 * Multi-key sequences (SPEC §8.9): `g n` means G, then N within a short
 * delay. The matcher remembers the chords pressed so far and tells whether
 * the latest one completes a binding, may still complete one, or does not.
 */
export const sequenceTimeout = 1000

export interface SequenceEntry<T> {
  chords: readonly string[]
  value: T
}

export type SequenceResult<T> = { kind: 'match'; value: T } | { kind: 'pending' } | { kind: 'none' }

function startsWith(chords: readonly string[], prefix: readonly string[]): boolean {
  return prefix.length <= chords.length && prefix.every((chord, index) => chords[index] === chord)
}

/**
 * Outcome of the chords pressed so far against the available bindings. A
 * complete binding wins over a longer one starting the same way.
 */
export function resolveSequence<T>(
  pressed: readonly string[],
  entries: readonly SequenceEntry<T>[]
): SequenceResult<T> {
  const exact = entries.find(
    (entry) => entry.chords.length === pressed.length && startsWith(entry.chords, pressed)
  )
  if (exact) return { kind: 'match', value: exact.value }
  const longer = entries.some(
    (entry) => entry.chords.length > pressed.length && startsWith(entry.chords, pressed)
  )
  return longer ? { kind: 'pending' } : { kind: 'none' }
}

export interface SequenceMatcher {
  press<T>(chord: string, entries: readonly SequenceEntry<T>[]): SequenceResult<T>
  reset(): void
}

/**
 * Keeps the chords of a sequence in progress; they are forgotten after
 * `timeout` ms without a key. A chord that does not continue the sequence
 * is tried again on its own (it may start another one).
 */
export function createSequenceMatcher(
  timeout = sequenceTimeout,
  now: () => number = () => Date.now()
): SequenceMatcher {
  let pending: string[] = []
  let lastAt = 0

  function attempt<T>(chords: string[], entries: readonly SequenceEntry<T>[]): SequenceResult<T> {
    const result = resolveSequence(chords, entries)
    pending = result.kind === 'pending' ? chords : []
    return result
  }

  function press<T>(chord: string, entries: readonly SequenceEntry<T>[]): SequenceResult<T> {
    const time = now()
    if (time - lastAt > timeout) pending = []
    lastAt = time
    const hadPending = pending.length > 0
    const result = attempt([...pending, chord], entries)
    return result.kind === 'none' && hadPending ? attempt([chord], entries) : result
  }

  return {
    press,
    reset: () => {
      pending = []
    },
  }
}

/** Longest sequence the shortcut recorder takes (`mod+k mod+s`). */
export const maxRecordedChords = 2

/**
 * Chords recorded so far once `chord` is pressed `elapsed` ms after the
 * previous one: a pause, or a full sequence, starts a new recording.
 */
export function recordChord(recorded: readonly string[], chord: string, elapsed: number): string[] {
  const restart = recorded.length >= maxRecordedChords || elapsed > sequenceTimeout
  return restart ? [chord] : [...recorded, chord]
}
