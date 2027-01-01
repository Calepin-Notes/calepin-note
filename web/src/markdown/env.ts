import type { Env } from 'markdown-it'
import type { GithubPermalink } from '@calepin/shared'
import type { GithubSnippetFailure, GithubSnippetState } from '@/helpers/github_snippets'

/** GitHub alert types (SPEC §8.2). */
export const alertTypes = ['note', 'tip', 'important', 'warning', 'caution'] as const
export type AlertType = (typeof alertTypes)[number]

/** Localized texts the renderer writes into the preview. */
export interface PreviewLabels {
  copy: string
  zoomIn: string
  zoomOut: string
  resetZoom: string
  fullscreen: string
  /** Accessible name of a diagram's area, with the keys that move it. */
  diagram: string
  /** Prefix of an attachment image's accessible name (« Ouvrir l'image »). */
  openImage: string
  /** Button that turns a list into another kind; left out where the note cannot be changed. */
  convertList?: string
  alerts: Record<AlertType, string>
  githubSnippet: GithubSnippetLabels
}

/** Texts of a GitHub code snippet (SPEC §8.3). */
export interface GithubSnippetLabels {
  /** Shown while the code is being fetched. */
  loading: string
  /** Shown when the range was cut to the longest snippet. */
  truncated: string
  /** Tooltip of the link to the file on GitHub. */
  open: string
  errors: Record<GithubSnippetFailure, string>
}

/** Per-render state passed to every markdown-it rule. */
export interface RenderEnv extends Env {
  labels: PreviewLabels
  /** Cached highlighted HTML of a code block, or `null` (plain until it is ready). */
  highlight: (code: string, lang: string) => string | null
  /**
   * Random token of this render: the elements the renderer writes carry it,
   * so the sanitizer can tell them from raw HTML written in the note.
   */
  nonce: string
  /** Code blocks met while rendering, for the highlighter. */
  codeBlocks: { code: string; lang: string }[]
  /**
   * Whether a GitHub link alone in its paragraph is looked at all (a device
   * setting): when false it stays an ordinary link and is not listed.
   */
  githubSnippets: boolean
  /**
   * What is known of the code behind a GitHub link that stands alone in a
   * paragraph; `null` leaves the paragraph as an ordinary link.
   */
  githubSnippet: (link: GithubPermalink) => GithubSnippetState | null
  /** Such links met while rendering, for the snippet loader. */
  githubLinks: GithubPermalink[]
}

export function isRenderEnv(env: unknown): env is RenderEnv {
  return typeof env === 'object' && env !== null && 'labels' in env && 'nonce' in env
}
