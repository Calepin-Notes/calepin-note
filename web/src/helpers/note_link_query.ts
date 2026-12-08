/**
 * What the user types after `[[` to link a note (SPEC §8.2):
 * `title`, `title#heading` for a heading, `title:12` or `title:12-20` for
 * lines.
 */
export interface LinkQuery {
  title: string
  heading: string | null
  lines: { from: number; to: number } | null
}

interface LinkableNote {
  id: string
  title: string
  updated_at: string
  trashed_at: string | null
}

const linesSuffix = /:(\d+)(?:-(\d+))?$/

export function parseLinkQuery(raw: string): LinkQuery {
  const hash = raw.indexOf('#')
  if (hash >= 0) return { title: raw.slice(0, hash).trim(), heading: raw.slice(hash + 1).trim(), lines: null }
  const lines = linesSuffix.exec(raw)
  if (!lines) return { title: raw.trim(), heading: null, lines: null }
  const from = Number(lines[1])
  const to = lines[2] ? Number(lines[2]) : from
  return {
    title: raw.slice(0, lines.index).trim(),
    heading: null,
    lines: { from: Math.min(from, to), to: Math.max(from, to) },
  }
}

/** Lower case without accents, for matching. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

/** 0: exact title, 1: title starts with the query, 2: contains it, null: no match. */
function matchRank(title: string, query: string): number | null {
  const folded = foldText(title)
  if (folded === query) return 0
  if (folded.startsWith(query)) return 1
  return folded.includes(query) ? 2 : null
}

/**
 * Live notes whose title matches, best matches first, then the most
 * recently modified. An empty query lists the most recent notes.
 */
export function rankNotes<T extends LinkableNote>(notes: readonly T[], query: string, limit = 20): T[] {
  const folded = foldText(query.trim())
  return notes
    .filter((note) => note.trashed_at === null)
    .flatMap((note) => {
      const rank = matchRank(note.title, folded)
      return rank === null ? [] : [{ note, rank }]
    })
    .sort((a, b) => a.rank - b.rank || b.note.updated_at.localeCompare(a.note.updated_at))
    .slice(0, limit)
    .map(({ note }) => note)
}

/** Whether a live note has exactly this title (ignoring case and accents). */
export function hasExactTitle(notes: readonly LinkableNote[], title: string): boolean {
  const folded = foldText(title.trim())
  return notes.some((note) => note.trashed_at === null && foldText(note.title) === folded)
}
