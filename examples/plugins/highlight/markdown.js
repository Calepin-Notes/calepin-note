// @ts-check

/**
 * `==text==` on one line: not empty, no `=` inside, no space just inside
 * the marks. Shared by the Markdown rule and the editor's decoration.
 */
const contentPattern = /^[^\s=](?:[^=\n]*[^\s=])?$/
export const highlightPattern = /(?<![\\=])==[^\s=](?:[^=\n]*?[^\s=])?==/g

/**
 * Reads `==text==` at the current position as `<mark>text</mark>`; the text
 * inside is parsed like any inline Markdown (`==a **b**==` works).
 *
 * @param {import('markdown-it').StateInline} state
 * @param {boolean} silent
 */
function highlight(state, silent) {
  const start = state.pos
  if (state.src.slice(start, start + 2) !== '==') return false
  const end = state.src.indexOf('==', start + 2)
  if (end < 0 || end + 2 > state.posMax) return false
  if (!contentPattern.test(state.src.slice(start + 2, end))) return false

  if (!silent) {
    const max = state.posMax
    state.push('mark_open', 'mark', 1).markup = '=='
    state.pos = start + 2
    state.posMax = end
    state.md.inline.tokenize(state)
    state.posMax = max
    state.push('mark_close', 'mark', -1).markup = '=='
  }
  state.pos = end + 2
  return true
}

/** @type {import('../calepin-plugin').PluginMarkdownRule} */
export function highlightRule(md) {
  md.inline.ruler.before('emphasis', 'highlight', highlight)
}
