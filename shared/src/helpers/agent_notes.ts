import { entityFieldLimits } from '../entities.js'

/**
 * Pure rules of the note tools for agents and scripts: the MCP tools
 * (SPEC §10) and the desktop app's local HTTP server (SPEC §8.10).
 */

/** A notebook as the tools match it. */
export interface NotebookRef {
  id: string
  name: string
}

export type NotebookMatch<N extends NotebookRef> =
  { kind: 'found'; notebook: N } | { kind: 'missing' } | { kind: 'ambiguous'; candidates: N[] }

const normalizeName = (name: string) => name.trim().toLocaleLowerCase()

/**
 * The notebook an agent designates by id, or by name (case-insensitive,
 * trimmed). Several notebooks with that name: ambiguous, the agent must
 * pass an id.
 */
export function matchNotebook<N extends NotebookRef>(
  notebooks: readonly N[],
  reference: string
): NotebookMatch<N> {
  const byId = notebooks.find((notebook) => notebook.id === reference)
  if (byId) return { kind: 'found', notebook: byId }
  const wanted = normalizeName(reference)
  const candidates = notebooks.filter((notebook) => normalizeName(notebook.name) === wanted)
  if (candidates.length === 0) return { kind: 'missing' }
  if (candidates.length > 1) return { kind: 'ambiguous', candidates }
  return { kind: 'found', notebook: candidates[0]! }
}

/**
 * Notebook used when an agent names none: the default one, otherwise the
 * first by position. `null` when the user has no notebook yet.
 */
export function defaultNotebook<N extends NotebookRef & { isDefault: boolean; position: number }>(
  notebooks: readonly N[]
): N | null {
  const sorted = notebooks.toSorted((a, b) => a.position - b.position)
  return sorted.find((notebook) => notebook.isDefault) ?? sorted[0] ?? null
}

/**
 * Tag names to apply: trimmed, empty ones dropped, duplicates (ignoring
 * case) kept once, first spelling wins.
 */
export function uniqueTagNames(names: readonly string[]): string[] {
  const seen = new Set<string>()
  return names
    .map((name) => name.trim())
    .filter((name) => {
      const key = name.toLocaleLowerCase()
      if (name === '' || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

/**
 * Body after `append_to_note`: the text on a new line, never glued to the
 * last line of the note.
 */
export function appendToBody(body: string, text: string): string {
  if (body === '' || body.endsWith('\n')) return `${body}${text}`
  return `${body}\n${text}`
}

/** First characters of a body, white space collapsed, for search results. */
export function noteExcerpt(body: string, length: number): string {
  const flat = body.replace(/\s+/g, ' ').trim()
  const chars = [...flat]
  return chars.length <= length ? flat : `${chars.slice(0, length).join('')}…`
}

/**
 * Links to add and remove so that a note carries exactly `wanted` tags.
 */
export function tagLinkChanges(
  current: readonly { id: string; tagId: string }[],
  wanted: readonly string[]
): { add: string[]; remove: string[] } {
  const wantedSet = new Set(wanted)
  const currentTags = new Set(current.map((link) => link.tagId))
  return {
    add: wanted.filter((tagId) => !currentTags.has(tagId)),
    remove: current.filter((link) => !wantedSet.has(link.tagId)).map((link) => link.id),
  }
}

/**
 * Follows a notebook path (names from the top level, as in a template's
 * front matter) as far as existing notebooks go: the deepest one found
 * and the names below it that do not exist yet. Names compare like
 * `matchNotebook`; the first sibling by position wins.
 */
export function walkNotebookPath<
  N extends NotebookRef & { parentId: string | null; position: number },
>(notebooks: readonly N[], path: readonly string[]): { parent: N | null; missing: string[] } {
  const names = path.map((name) => name.trim()).filter((name) => name !== '')
  const sorted = notebooks.toSorted((a, b) => a.position - b.position)
  return names.reduce<{ parent: N | null; missing: string[] }>(
    (walk, name) => {
      if (walk.missing.length > 0) return { parent: walk.parent, missing: [...walk.missing, name] }
      const child = sorted.find(
        (notebook) =>
          notebook.parentId === (walk.parent?.id ?? null) &&
          normalizeName(notebook.name) === normalizeName(name)
      )
      return child ? { parent: child, missing: [] } : { parent: walk.parent, missing: [name] }
    },
    { parent: null, missing: [] }
  )
}

/** Note fields whose length the sync validators bound. */
export interface BoundedNoteFields {
  title?: string | null
  body?: string | null
  tags?: readonly string[] | null
  notebookPath?: readonly string[] | null
}

/** A field over its limit, as the agent should read it. */
export interface FieldOverLimit {
  field: 'title' | 'body' | 'tags' | 'notebook'
  limit: number
}

const longerThan = (limit: number) => (value: string) => value.length > limit

/**
 * The first field longer than the apps accept (`entityFieldLimits`), or
 * `null`. A note stored past these limits could no longer be synced.
 */
export function fieldOverLimit(fields: BoundedNoteFields): FieldOverLimit | null {
  const checks: [FieldOverLimit, boolean][] = [
    [
      { field: 'title', limit: entityFieldLimits.title },
      longerThan(entityFieldLimits.title)(fields.title ?? ''),
    ],
    [
      { field: 'body', limit: entityFieldLimits.body },
      longerThan(entityFieldLimits.body)(fields.body ?? ''),
    ],
    [
      { field: 'tags', limit: entityFieldLimits.tagName },
      (fields.tags ?? []).some(longerThan(entityFieldLimits.tagName)),
    ],
    [
      { field: 'notebook', limit: entityFieldLimits.notebookName },
      (fields.notebookPath ?? []).some(longerThan(entityFieldLimits.notebookName)),
    ],
  ]
  return checks.find(([, over]) => over)?.[0] ?? null
}

/** Note fields an `update_note` call may set. */
export interface EditableNoteFields {
  title?: string
  body?: string
  status?: string
}

/**
 * The fields of `requested` that differ from the note's current values:
 * a call that sets a field to its current value changes nothing.
 */
export function changedNoteFields<F extends EditableNoteFields>(
  current: Required<EditableNoteFields>,
  requested: F
): Partial<F> {
  return Object.fromEntries(
    Object.entries(requested).filter(
      ([key, value]) => value !== undefined && value !== current[key as keyof EditableNoteFields]
    )
  ) as Partial<F>
}
