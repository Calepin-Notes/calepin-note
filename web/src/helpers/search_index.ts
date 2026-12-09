import MiniSearch from 'minisearch'
import type { Note } from '@calepin/shared'
import type { SearchTerm, SearchTextField } from '@calepin/shared'
import { containsPhrase } from './search_text'
import type { SearchPattern } from './text_search'
import { foldText, foldWithOffsets, type FoldedText } from './text_fold'

/**
 * Full-text index of the local notes (SPEC §8.5), MiniSearch over the
 * title and the body, case and accents ignored. Kept up to date note by
 * note (`update` only re-indexes notes whose version changed), so that
 * typing in a note or a sync pull never rebuilds it all (SPEC §12: 5,000
 * notes); `update` also takes a batch size, to build it in idle chunks.
 */
interface IndexedNote {
  id: string
  title: string
  body: string
}

/** Folded copies for phrase matching (see `foldWithOffsets`). */
export interface FoldedNote {
  title: FoldedText
  body: FoldedText
}

const indexedFields: Record<SearchTextField, string[]> = {
  any: ['title', 'body'],
  title: ['title'],
  body: ['body'],
}

/** A term without letters or digits (`#`, `->`) gives MiniSearch no token: it is matched as text. */
const hasWord = /[\p{L}\p{N}]/u

const tokenizeText = MiniSearch.getDefault('tokenize') as (text: string) => string[]

/**
 * Words the index looks for in a term: MiniSearch's own tokens (`foo-bar`
 * is `foo` and `bar`), or the whole text for a phrase or a term without
 * words. Highlights and snippets use them too, so they show what matched.
 */
export function searchWords(term: Pick<SearchTerm, 'text' | 'phrase'>): string[] {
  if (term.phrase || !hasWord.test(term.text)) return [term.text]
  return tokenizeText(term.text).filter((word) => word !== '')
}

/**
 * How the parts of a term are matched by `idsFor`, for highlights and
 * snippets: words whole, or as prefixes while the term is being typed;
 * phrases and terms without words anywhere in the text.
 */
export function searchPatterns(term: Pick<SearchTerm, 'text' | 'phrase' | 'partial'>): SearchPattern[] {
  if (term.phrase || !hasWord.test(term.text)) return [{ text: term.text, mode: 'text' }]
  const mode = term.partial ? 'prefix' : 'word'
  return searchWords(term).map((text) => ({ text, mode }))
}

/** What tells two versions of a note apart: its revision and its modification time. */
export function noteVersion(note: Pick<Note, 'revision' | 'updated_at'>): string {
  return `${note.revision}:${note.updated_at}`
}

export class NoteSearchIndex {
  readonly #index = new MiniSearch<IndexedNote>({
    fields: ['title', 'body'],
    tokenize: tokenizeText,
    processTerm: (term) => foldText(term),
  })
  /** Version (`noteVersion`) of each indexed note. */
  readonly #versions = new Map<string, string>()
  readonly #folded = new Map<string, FoldedNote>()

  /**
   * Brings the index to `notes`, re-indexing at most `limit` changed notes
   * (removed ones always go); returns whether anything changed.
   */
  update(notes: readonly Note[], limit = Infinity): boolean {
    const live = new Set(notes.map((note) => note.id))
    const removed = [...this.#versions.keys()].filter((id) => !live.has(id))
    const changed = this.#stale(notes).slice(0, limit)
    this.#index.discardAll(removed)
    for (const id of removed) {
      this.#versions.delete(id)
      this.#folded.delete(id)
    }
    for (const note of changed) this.#put(note)
    return removed.length > 0 || changed.length > 0
  }

  /** How many of `notes` are missing from the index or indexed in an older version. */
  staleCount(notes: readonly Note[]): number {
    return this.#stale(notes).length
  }

  #stale(notes: readonly Note[]): Note[] {
    return notes.filter((note) => this.#versions.get(note.id) !== noteVersion(note))
  }

  #put(note: Note): void {
    const document = { id: note.id, title: note.title, body: note.body }
    if (this.#versions.has(note.id)) this.#index.replace(document)
    else this.#index.add(document)
    this.#versions.set(note.id, noteVersion(note))
    this.#folded.set(note.id, { title: foldWithOffsets(note.title), body: foldWithOffsets(note.body) })
  }

  get size(): number {
    return this.#versions.size
  }

  folded(id: string): FoldedNote | undefined {
    return this.#folded.get(id)
  }

  /**
   * Ids of the notes a term matches: words through the index (all of a
   * term's words, the one being typed as a prefix), phrases as text.
   */
  idsFor(term: SearchTerm): Set<string> {
    if (term.phrase || !hasWord.test(term.text)) return this.#idsWithText(term)
    const results = this.#index.search(term.text, {
      fields: indexedFields[term.field],
      prefix: term.partial && !term.negated,
      combineWith: 'AND',
    })
    return new Set(results.map((result) => String(result.id)))
  }

  #idsWithText(term: SearchTerm): Set<string> {
    const fields = indexedFields[term.field] as (keyof FoldedNote)[]
    return new Set(
      [...this.#folded]
        .filter(([, folded]) => fields.some((field) => containsPhrase(folded[field].folded, term.text)))
        .map(([id]) => id)
    )
  }
}
