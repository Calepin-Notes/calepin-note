import type { SearchQuery, SearchTerm } from '@calepin/shared'
import type { ListedNote } from './note_summary'
import { searchWords, type NoteSearchIndex } from './search_index'
import type { NotePredicate } from './search_filters'

/**
 * Results of the note search (SPEC §8.5) and how they combine with the
 * current view: every part of the query must hold (AND), excluded terms
 * and filters remove notes.
 */
export interface SearchInput {
  notes: readonly ListedNote[]
  index: NoteSearchIndex
  query: SearchQuery
  predicates: readonly NotePredicate[]
}

function intersect(ids: Set<string>, others: ReadonlySet<string>): Set<string> {
  return new Set([...ids].filter((id) => others.has(id)))
}

function applyTerm(ids: Set<string>, term: SearchTerm, index: NoteSearchIndex): Set<string> {
  const matched = index.idsFor(term)
  return term.negated ? new Set([...ids].filter((id) => !matched.has(id))) : intersect(ids, matched)
}

/** Ids of the notes matching the whole query. */
export function matchingNoteIds({ notes, index, query, predicates }: SearchInput): Set<string> {
  const filtered = new Set(
    notes.filter((note) => predicates.every((matches) => matches(note))).map((note) => note.id)
  )
  // Narrowing terms first: excluded ones then only scan what is left.
  const ordered = query.terms.toSorted((a, b) => Number(a.negated) - Number(b.negated))
  return ordered.reduce((ids, term) => (ids.size === 0 ? ids : applyTerm(ids, term, index)), filtered)
}

/** Whether a query looks for some text: filters and exclusions alone rank nothing. */
export function isRankable(query: SearchQuery): boolean {
  return query.terms.some((term) => !term.negated)
}

/** How well each note matches the texts looked for, for the sort by relevance. */
export function relevanceScores(query: SearchQuery, index: NoteSearchIndex): Map<string, number> {
  const scores = new Map<string, number>()
  for (const term of query.terms.filter((item) => !item.negated)) {
    for (const [id, score] of index.scoresFor(term)) scores.set(id, (scores.get(id) ?? 0) + score)
  }
  return scores
}

/**
 * Identity of a parsed query: two inputs parsed the same way (extra spaces,
 * case of a qualifier) give the same results, so they share a key.
 */
export function searchQueryKey(query: SearchQuery): string {
  return JSON.stringify(query)
}

/** The notes of a list that are in the results (all of them when no search is active). */
export function keepMatches<T extends ListedNote>(notes: readonly T[], ids: ReadonlySet<string> | null): T[] {
  return ids === null ? [...notes] : notes.filter((note) => ids.has(note.id))
}

/**
 * A positive `book:` names the notebooks to search: it replaces the scope
 * of a notebook view instead of narrowing it.
 */
export function targetsNotebooks(query: SearchQuery): boolean {
  return query.filters.some((filter) => filter.kind === 'book' && !filter.negated)
}

export interface HighlightTerms {
  title: string[]
  body: string[]
}

/**
 * Texts to highlight in a result's title and body: the terms looked for
 * there, split into words like the index splits them (`foo-bar` matched
 * "foo bar", so both words are marked).
 */
export function highlightTerms(query: SearchQuery): HighlightTerms {
  const wanted = query.terms.filter((term) => !term.negated)
  const textsIn = (field: 'title' | 'body') =>
    wanted.filter((term) => term.field === 'any' || term.field === field).flatMap(searchWords)
  return { title: textsIn('title'), body: textsIn('body') }
}
