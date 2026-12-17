// @ts-check

/** Words read in a minute, for the reading time. */
export const wordsPerMinute = 230

/**
 * @typedef {object} NoteStats
 * @property {number} words
 * @property {number} characters line breaks aside
 * @property {number} minutes reading time, rounded up (0 for no words)
 */

/**
 * Counts a note's words with the platform's word segmenter (punctuation
 * is no word). Markdown marks and code are counted as plain text.
 *
 * @param {string} body
 * @param {string} locale
 * @returns {NoteStats}
 */
export function noteStats(body, locale) {
  const segmenter = new Intl.Segmenter(locale, { granularity: 'word' })
  const words = [...segmenter.segment(body)].filter((segment) => segment.isWordLike).length
  const characters = [...body.replace(/\r?\n/g, '')].length
  return { words, characters, minutes: Math.ceil(words / wordsPerMinute) }
}
