import type { MarkdownIt, RendererRule, Token } from 'markdown-it'
import { isRenderEnv } from './env'
import { previewButton } from './fence_rules'
import { icons } from './icons'

/** Tokens that open and close a list that is in no other list. */
export function outerLists(tokens: readonly Token[]): { open: Token; close: Token; inside: Token[] }[] {
  const lists: { open: Token; close: Token; inside: Token[] }[] = []
  let depth = 0
  let start = 0
  for (const [index, token] of tokens.entries()) {
    if (!/^(bullet|ordered)_list_(open|close)$/.test(token.type)) continue
    depth += token.nesting
    const open = tokens[start]
    if (token.nesting === 1 && depth === 1) start = index
    else if (depth === 0 && open) lists.push({ open, close: token, inside: tokens.slice(start, index) })
  }
  return lists
}

/**
 * Button that turns a list into another kind (SPEC §8.3), before each list
 * that is in no other one. Only a preview whose note can be changed asks for
 * it, by giving its label (`convertList`).
 */
const wrapper = 'convertible_list'

export function listRules(md: MarkdownIt): void {
  md.core.ruler.push(wrapper, (state) => {
    const env: unknown = state.env
    if (!isRenderEnv(env) || !env.labels.convertList) return
    const lists = outerLists(state.tokens)
    const opens = new Set<Token>(lists.map((list) => list.open))
    const closes = new Set<Token>(lists.map((list) => list.close))
    state.tokens = state.tokens.flatMap((token) => {
      if (opens.has(token)) return [new state.Token(`${wrapper}_open`, 'div', 1), token]
      return closes.has(token) ? [token, new state.Token(`${wrapper}_close`, 'div', -1)] : [token]
    })
  })

  const renderOpen: RendererRule = (_tokens, _index, _options, env) => {
    if (!isRenderEnv(env) || !env.labels.convertList) return '<div>'
    return (
      `<div class="convertible-list"><div class="list-convert" data-trust-tree="${env.nonce}">` +
      `${previewButton('convert-list', env.labels.convertList, icons.convertList, 'aria-haspopup="menu"')}</div>`
    )
  }
  md.renderer.rules[`${wrapper}_open`] = renderOpen
}
