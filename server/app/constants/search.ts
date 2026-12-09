/**
 * Characters of a note body covered by the full-text index (the title is
 * always searched in full). A tsvector holds at most 1 MB: 100 000
 * characters stay below it whatever the script. Changing this value needs
 * a migration recreating `notes_search_vector_index`, and the query must
 * use the very same expression to hit the index.
 */
export const searchedBodyLength = 100_000

/** Default and largest number of results of `search_notes`. */
export const defaultSearchLimit = 20
export const maxSearchLimit = 100
