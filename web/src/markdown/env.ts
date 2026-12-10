import type { Env } from 'markdown-it'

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
  /** Prefix of an attachment image's accessible name (« Ouvrir l'image »). */
  openImage: string
  alerts: Record<AlertType, string>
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
}

export function isRenderEnv(env: unknown): env is RenderEnv {
  return typeof env === 'object' && env !== null && 'labels' in env && 'nonce' in env
}
