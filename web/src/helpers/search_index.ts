import MiniSearch from 'minisearch'
import type { Note } from '@calepin/shared'
import type { SearchTerm, SearchTextField } from '@calepin/shared'
import { foldText } from './note_link_query'
import { containsPhrase, foldKeepingOffsets } from './search_text'

/**
 * Full-text index of the local notes (SPEC §8.5), MiniSearch over the
 * title and the body, case and accents ignored. Kept up to date note by
 * note (`update` only re-indexes notes whose `updated_at` changed), so that
 * typing in a note or a sync pull never rebuilds it all (SPEC §12: 5,000 notes).
 */
interface IndexedNote {
  id: string
  title: string
  body: string
}

/** Folded copies for phrase matching and snippets (see `foldKeepingOffsets`). */
export interface FoldedNote {
  title: string
  body: string
}

const indexedFields: Record<SearchTextField, string[]> = {
  any: ['title', 'body'],
  title: ['title'],
  body: ['body'],
}

/** A term without letters or digits (`#`, `->`) gives MiniSearch no token: it is matched as text. */
const hasWord = /[\p{L}\p{N}]/u

export class NoteSearchIndex {
  readonly #index = new MiniSearch<IndexedNote>({
    fields: ['title', 'body'],
    processTerm: (term) => foldText(term),
  })
  /** `updated_at` of each indexed note. */
  readonly #versions = new Map<string, string>()
  readonly #folded = new Map<string, FoldedNote>()

  /** Brings the index to `notes`; returns whether anything changed. */
  update(notes: readonly Note[]): boolean {
    const live = new Set(notes.map((note) => note.id))
    const removed = [...this.#versions.keys()].filter((id) => !live.has(id))
    const changed = notes.filter((note) => this.#versions.get(note.id) !== note.updated_at)
    this.#index.discardAll(removed)
    for (const id of removed) {
      this.#versions.delete(id)
      this.#folded.delete(id)
    }
    for (const note of changed) this.#put(note)
    return removed.length > 0 || changed.length > 0
  }

  #put(note: Note): void {
    const document = { id: note.id, title: note.title, body: note.body }
    if (this.#versions.has(note.id)) this.#index.replace(document)
    else this.#index.add(document)
    this.#versions.set(note.id, note.updated_at)
    this.#folded.set(note.id, { title: foldKeepingOffsets(note.title), body: foldKeepingOffsets(note.body) })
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
        .filter(([, folded]) => fields.some((field) => containsPhrase(folded[field], term.text)))
        .map(([id]) => id)
    )
  }
}
