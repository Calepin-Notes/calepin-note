import MiniSearch from 'minisearch'
import type { Note } from '@calepin/shared'
import type { SearchTerm, SearchTextField } from '@calepin/shared'
import { withoutInlineFormatting } from './plain_markdown'
import { containsPhrase } from './search_text'
import { foldText, foldWithOffsets, type FoldedText } from './text_fold'

/**
 * Full-text index of the local notes (SPEC §8.5), MiniSearch over the
 * title and the body, case and accents ignored. Kept up to date note by
 * note (`update` only re-indexes notes whose version changed), so that
 * typing in a note or a sync pull never rebuilds it all (SPEC §12: 5,000
 * notes); `update` also takes a batch size, to build it in idle chunks.
 * The list holds no bodies: the indexer reads the stale notes from Dexie
 * (`staleIds`, then `put`), and the index keeps the bodies for snippets.
 */
interface IndexedNote {
  id: string
  title: string
  body: string
}

/** Folded copies for phrase matching and snippets (see `foldWithOffsets`). */
export interface FoldedNote {
  title: FoldedText
  body: FoldedText
}

/** A body without its inline formatting, for the phrases the formatting cuts. */
export interface PlainBody {
  text: string
  folded: FoldedText
}

const indexedFields: Record<SearchTextField, string[]> = {
  any: ['title', 'body'],
  title: ['title'],
  body: ['body'],
}

/** Relevance: a word of the title says more about a note than one of its body. */
const fieldWeights = { title: 3, body: 1 }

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

/** What tells two versions of a note apart: its revision and its modification time. */
export function noteVersion(note: Pick<Note, 'revision' | 'updated_at'>): string {
  return `${note.revision}:${note.updated_at}`
}

/** What tells the index whether a note needs indexing again. */
export type VersionedNote = Pick<Note, 'id' | 'revision' | 'updated_at'>

export class NoteSearchIndex {
  readonly #index = new MiniSearch<IndexedNote>({
    fields: ['title', 'body'],
    tokenize: tokenizeText,
    processTerm: (term) => foldText(term),
  })
  /** Version (`noteVersion`) of each indexed note. */
  readonly #versions = new Map<string, string>()
  readonly #folded = new Map<string, FoldedNote>()
  /** Original bodies, for the snippets: the note list holds no bodies. */
  readonly #bodies = new Map<string, string>()
  /**
   * Bodies without their inline formatting, made by the first phrase search
   * that needs them and dropped when the note changes; `null` for a body
   * without any formatting (the common copy is enough).
   */
  readonly #plain = new Map<string, PlainBody | null>()

  /**
   * Brings the index to `notes`, re-indexing at most `limit` changed notes
   * (removed ones always go); returns whether anything changed.
   */
  update(notes: readonly Note[], limit = Infinity): boolean {
    const removed = this.prune(notes)
    const changed = this.#stale(notes).slice(0, limit)
    this.put(changed)
    return removed || changed.length > 0
  }

  /** Drops the notes that are not in `notes`; returns whether any was. */
  prune(notes: readonly VersionedNote[]): boolean {
    const live = new Set(notes.map((note) => note.id))
    const removed = [...this.#versions.keys()].filter((id) => !live.has(id))
    this.#index.discardAll(removed)
    for (const id of removed) {
      this.#versions.delete(id)
      this.#folded.delete(id)
      this.#bodies.delete(id)
      this.#plain.delete(id)
    }
    return removed.length > 0
  }

  /** Indexes full notes (body included), replacing their older versions. */
  put(notes: readonly Note[]): void {
    for (const note of notes) this.#put(note)
  }

  /** Ids of `notes` missing from the index or indexed in an older version. */
  staleIds(notes: readonly VersionedNote[]): string[] {
    return this.#stale(notes).map((note) => note.id)
  }

  /** How many of `notes` are missing from the index or indexed in an older version. */
  staleCount(notes: readonly VersionedNote[]): number {
    return this.#stale(notes).length
  }

  #stale<T extends VersionedNote>(notes: readonly T[]): T[] {
    return notes.filter((note) => this.#versions.get(note.id) !== noteVersion(note))
  }

  #put(note: Note): void {
    const document = { id: note.id, title: note.title, body: note.body }
    if (this.#versions.has(note.id)) this.#index.replace(document)
    else this.#index.add(document)
    this.#versions.set(note.id, noteVersion(note))
    this.#folded.set(note.id, { title: foldWithOffsets(note.title), body: foldWithOffsets(note.body) })
    this.#bodies.set(note.id, note.body)
    this.#plain.delete(note.id)
  }

  get size(): number {
    return this.#versions.size
  }

  folded(id: string): FoldedNote | undefined {
    return this.#folded.get(id)
  }

  /** Body of an indexed note, as indexed. */
  body(id: string): string | undefined {
    return this.#bodies.get(id)
  }

  /** Body of an indexed note without its inline formatting; `null` when it has none. */
  plain(id: string): PlainBody | null {
    const known = this.#plain.get(id)
    if (known !== undefined) return known
    const body = this.#bodies.get(id)
    if (body === undefined) return null
    const text = withoutInlineFormatting(body)
    const plain = text === body ? null : { text, folded: foldWithOffsets(text) }
    this.#plain.set(id, plain)
    return plain
  }

  /**
   * Ids of the notes a term matches: words through the index (all of a
   * term's words, the one being typed as a prefix), phrases as text, in the
   * body as written (`"**party"`) or as read, without its inline formatting.
   */
  idsFor(term: SearchTerm): Set<string> {
    return new Set(this.scoresFor(term).keys())
  }

  /**
   * How well each note a term matches does so (the ids are those of
   * `idsFor`): MiniSearch's score for words, the fields that hold it for a
   * phrase; in both, the title weighs more than the body.
   */
  scoresFor(term: SearchTerm): Map<string, number> {
    if (term.phrase || !hasWord.test(term.text)) return this.#textScores(term)
    const results = this.#index.search(term.text, {
      fields: indexedFields[term.field],
      prefix: term.partial && !term.negated,
      combineWith: 'AND',
      boost: fieldWeights,
    })
    return new Map(results.map((result) => [String(result.id), result.score]))
  }

  #textScores(term: SearchTerm): Map<string, number> {
    const fields = indexedFields[term.field] as (keyof FoldedNote)[]
    const holds = (id: string, folded: FoldedNote, field: keyof FoldedNote) =>
      containsPhrase(folded[field].folded, term.text) ||
      (term.phrase && field === 'body' && this.#plainHolds(id, term.text))
    const score = (id: string, folded: FoldedNote) =>
      fields.filter((field) => holds(id, folded, field)).reduce((sum, field) => sum + fieldWeights[field], 0)
    return new Map(
      [...this.#folded].map(([id, folded]) => [id, score(id, folded)] as const).filter(([, sum]) => sum > 0)
    )
  }

  #plainHolds(id: string, phrase: string): boolean {
    const plain = this.plain(id)
    return plain !== null && containsPhrase(plain.folded.folded, phrase)
  }
}
