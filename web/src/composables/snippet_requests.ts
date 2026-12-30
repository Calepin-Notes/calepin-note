import { githubSnippetKey, type GithubPermalink } from '@calepin/shared'
import { loadGithubSnippets } from '@/markdown/github_snippets'

/** A link being typed is asked to GitHub once it has not changed for this long, in ms. */
export const snippetSettleDelay = 800

export interface SnippetRequests {
  /**
   * Asks for the code of the links of a render. With `typed`, the links that
   * were not in the note before this change wait for the typing to settle.
   */
  ask(links: readonly GithubPermalink[], typed: boolean): void
  /** Forgets the links: another note is shown. */
  reset(): void
}

/**
 * When a preview asks for the code of its GitHub links (SPEC §8.3). Typing
 * `#L10-L20` goes through `#L1`, `#L10` and `#L10-L2`, all valid links: only
 * the last one is worth a request and a row of the local cache. A new link is
 * therefore looked for in the cache at once, and on the network a moment later.
 */
export function createSnippetRequests(): SnippetRequests {
  /** Links of the note already asked to the network. */
  let asked = new Set<string>()
  let waiting = new Map<string, GithubPermalink>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const load = (links: readonly GithubPermalink[], network: boolean): void => {
    // Its results come through `onGithubSnippetsChange`, whichever preview asked.
    if (links.length > 0) void loadGithubSnippets(links, { network }).catch(() => undefined)
  }

  function settle(): void {
    const links = [...waiting.values()]
    asked = new Set([...asked, ...waiting.keys()])
    waiting = new Map()
    load(links, true)
  }

  function ask(links: readonly GithubPermalink[], typed: boolean): void {
    const current = new Map(links.map((link) => [githubSnippetKey(link), link]))
    const waits = (key: string): boolean => !asked.has(key) && (typed || waiting.has(key))
    const next = new Map([...current].filter(([key]) => waits(key)))
    const ready = new Map([...current].filter(([key]) => !waits(key)))
    // The same links still waiting (typing elsewhere in the note) keep their turn.
    const changed = next.size !== waiting.size || [...next.keys()].some((key) => !waiting.has(key))
    asked = new Set(ready.keys())
    waiting = next
    load([...ready.values()], true)
    load([...next.values()], false)
    if (!changed) return
    clearTimeout(timer)
    if (next.size > 0) timer = setTimeout(settle, snippetSettleDelay)
  }

  function reset(): void {
    clearTimeout(timer)
    asked = new Set()
    waiting = new Map()
  }

  return { ask, reset }
}
