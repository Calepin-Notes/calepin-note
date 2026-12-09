import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Note from '#models/note'
import NoteTag from '#models/note_tag'
import Tag from '#models/tag'
import OwnedRepository from '#services/owned_repository'
import AgentLibraryService from '#services/agent_library_service'
import { defaultSearchLimit, maxSearchLimit, searchedBodyLength } from '#constants/search'
import { escapeLikePattern } from '#helpers/text'
import type { NoteSearchInput } from '#types/agents'

/** Same expression as `notes_search_vector_index`, so that the index is used. */
const searchVector = `to_tsvector('simple', f_unaccent(notes.title || ' ' || left(notes.body, ${searchedBodyLength})))`
const searchQuery = `websearch_to_tsquery('simple', f_unaccent(?))`
/** Same expression as `notes_title_trigram_index`. */
const titleKey = 'f_unaccent(lower(notes.title))'

/**
 * Search of the MCP `search_notes` tool (SPEC §10): PostgreSQL full text
 * (title and the start of the body, accents ignored, `websearch` syntax)
 * or a title close to the query (`pg_trgm`) or containing it. Trashed and
 * deleted notes are left out. Best matches first, then the latest.
 */
@inject()
export default class NoteSearchService {
  constructor(private library: AgentLibraryService) {}

  async search(
    trx: TransactionClientContract,
    userId: string,
    input: NoteSearchInput
  ): Promise<Note[]> {
    const limit = Math.min(input.limit ?? defaultSearchLimit, maxSearchLimit)
    const query = new OwnedRepository(Note, userId, trx)
      .query()
      .whereNull('notes.deleted_at')
      .whereNull('notes.trashed_at')
      .where((match) => {
        match
          .whereRaw(`${searchVector} @@ ${searchQuery}`, [input.query])
          .orWhereRaw(`${titleKey} % f_unaccent(lower(?))`, [input.query])
          .orWhereRaw(`${titleKey} LIKE '%' || f_unaccent(lower(?)) || '%'`, [
            escapeLikePattern(input.query),
          ])
      })
      .select(
        db.raw(
          `ts_rank(${searchVector}, ${searchQuery}) + similarity(${titleKey}, f_unaccent(lower(?))) AS search_rank`,
          [input.query, input.query]
        )
      )
      .orderBy('search_rank', 'desc')
      .orderBy('notes.updated_at', 'desc')
      .limit(limit)
    if (input.status !== undefined) {
      query.where('notes.status', input.status)
    }
    if (input.notebook !== undefined) {
      const notebook = await this.library.resolveNotebook(trx, userId, input.notebook)
      query.where('notes.notebook_id', notebook.id)
    }
    if (input.tag !== undefined) {
      query.whereIn('notes.id', this.notesTagged(trx, userId, input.tag))
    }
    return query
  }

  /** Ids of the user's notes carrying a tag, given by id or name. */
  private notesTagged(trx: TransactionClientContract, userId: string, tag: string) {
    const tagIds = new OwnedRepository(Tag, userId, trx)
      .query()
      .clearSelect()
      .select('tags.id')
      .whereNull('tags.deleted_at')
      .where((match) => {
        match
          .whereRaw('tags.id::text = ?', [tag.trim()])
          .orWhereRaw('lower(tags.name) = lower(?)', [tag.trim()])
      })
    return new OwnedRepository(NoteTag, userId, trx)
      .query()
      .clearSelect()
      .select('note_tags.note_id')
      .whereNull('note_tags.deleted_at')
      .whereIn('note_tags.tag_id', tagIds)
  }
}
