import { BaseSchema } from '@adonisjs/lucid/schema'
import { searchedBodyLength } from '#constants/search'

/**
 * Full-text and trigram search of the MCP `search_notes` tool (SPEC §10).
 *
 * - `unaccent` is not IMMUTABLE, so an index cannot use it directly:
 *   `f_unaccent` wraps it with an explicit dictionary;
 * - `simple` configuration: notes mix languages, no stemming;
 * - a tsvector holds at most 1 MB, so only the first `searchedBodyLength`
 *   characters of the body are indexed (a longer body would make the
 *   insert fail). The title is always searched in full.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.raw('CREATE EXTENSION IF NOT EXISTS unaccent')
    this.schema.raw(`
      CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
      LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
      AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$
    `)
    this.schema.raw(`
      CREATE INDEX notes_search_vector_index ON notes USING GIN (
        to_tsvector('simple', f_unaccent(title || ' ' || left(body, ${searchedBodyLength})))
      )
    `)
    this.schema.raw(
      'CREATE INDEX notes_title_trigram_index ON notes USING GIN (f_unaccent(lower(title)) gin_trgm_ops)'
    )
  }

  async down() {
    this.schema.raw('DROP INDEX IF EXISTS notes_title_trigram_index')
    this.schema.raw('DROP INDEX IF EXISTS notes_search_vector_index')
    this.schema.raw('DROP FUNCTION IF EXISTS f_unaccent(text)')
    this.schema.raw('DROP EXTENSION IF EXISTS unaccent')
  }
}
