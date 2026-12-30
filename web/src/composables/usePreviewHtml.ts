import { onScopeDispose, ref, watch, type Ref } from 'vue'
import type { GithubPermalink } from '@calepin/shared'
import type { GithubSnippetState } from '@/helpers/github_snippets'
import { cachedGithubSnippet, onGithubSnippetsChange, retryGithubSnippets } from '@/markdown/github_snippets'
import { cachedHighlight, hasCutHighlights, highlightBlocks } from '@/markdown/highlighter'
import { renderMarkdown, type PluginMarkdown } from '@/markdown/renderer'
import type { PreviewLabels } from '@/markdown/env'
import { createSnippetRequests } from './snippet_requests'

/** Pause before coloring again a block that a busy device left without colors, in ms. */
const cutRetryDelay = 2_000

/**
 * HTML of the preview, rendered from the note's Markdown after a short
 * pause in typing; code blocks are highlighted as soon as Shiki has their
 * language, which triggers one more render. A GitHub link alone in its
 * paragraph shows the code it points to (SPEC §8.3): a placeholder first,
 * then the code once the local cache or the network has it (a link being
 * typed waits a moment, see `createSnippetRequests`); links that failed are
 * tried again when the network comes back. With the device
 * setting off (`githubSnippets`), such a link stays a link and nothing is
 * asked, not even to the local cache; changing the setting renders again.
 */
/** The code known for a link, a placeholder otherwise. */
function previewSnippet(link: GithubPermalink): GithubSnippetState {
  return cachedGithubSnippet(link) ?? { status: 'pending' }
}

export interface PreviewHtmlOptions {
  /**
   * Id of the note being edited, which tells typing from opening another
   * note. Left out, the source is not typed and its links never wait.
   */
  editedNote?: Ref<string | undefined>
  /** Pause in typing before a render, in ms. */
  delay?: number
  /** While true (a diagram is full screen), renders wait. */
  paused?: Ref<boolean>
  /** The device setting; snippets are shown when it is left out. */
  githubSnippets?: Ref<boolean>
  /** Rules of the desktop app's plugins (#211); a rule added later renders again. */
  plugins?: Ref<PluginMarkdown | null>
}

export function usePreviewHtml(
  source: Ref<string>,
  labels: Ref<PreviewLabels>,
  options: PreviewHtmlOptions = {}
) {
  const {
    delay = 120,
    editedNote = ref(undefined),
    paused = ref(false),
    githubSnippets = ref(true),
    plugins = ref(null),
  } = options
  const snippetRequests = createSnippetRequests()
  const html = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let generation = 0
  let held = false
  /** The source changed since the last render. */
  let changed = false
  let shownNote = editedNote.value

  /**
   * Renders now, then once more when new highlighting is ready: only once,
   * so a note whose blocks do not all fit in the cache cannot loop. A block
   * cut by a busy device is tried again later, unless the note changes first;
   * the highlighter gives up on one that takes too long.
   */
  function render(afterHighlight = false): void {
    clearTimeout(retryTimer)
    generation += 1
    const current = generation
    const result = renderMarkdown(source.value, {
      labels: labels.value,
      highlight: cachedHighlight,
      githubSnippet: previewSnippet,
      githubSnippets: githubSnippets.value,
      plugins: plugins.value,
    })
    html.value = result.html
    if (afterHighlight) return
    askSnippets(result.githubLinks)
    void highlightBlocks(result.codeBlocks)
      .then((colored) => {
        if (current !== generation) return
        if (colored) render(true)
        if (hasCutHighlights(result.codeBlocks)) retryTimer = setTimeout(refresh, cutRetryDelay)
      })
      .catch(() => undefined)
  }

  function askSnippets(links: readonly GithubPermalink[]): void {
    const sameNote = editedNote.value !== undefined && editedNote.value === shownNote
    if (!sameNote) snippetRequests.reset()
    shownNote = editedNote.value
    snippetRequests.ask(links, sameNote && changed)
    changed = false
  }

  function schedule(): void {
    changed = true
    clearTimeout(timer)
    if (paused.value) {
      held = true
      return
    }
    timer = setTimeout(() => render(), delay)
  }

  /** Renders again at once, or when a full-screen diagram closes. */
  function refresh(): void {
    if (paused.value) {
      held = true
      return
    }
    clearTimeout(timer)
    render()
  }

  function onOnline(): void {
    retryGithubSnippets()
    refresh()
  }

  const stopListening = onGithubSnippetsChange(refresh)
  window.addEventListener('online', onOnline)
  watch(source, schedule)
  watch(paused, (isPaused) => {
    if (isPaused || !held) return
    held = false
    render()
  })
  watch([labels, githubSnippets, plugins], () => render())
  render()
  onScopeDispose(() => {
    // Highlighting still running renders nothing more.
    generation += 1
    clearTimeout(timer)
    clearTimeout(retryTimer)
    snippetRequests.reset()
    stopListening()
    window.removeEventListener('online', onOnline)
  })

  return { html, render }
}
