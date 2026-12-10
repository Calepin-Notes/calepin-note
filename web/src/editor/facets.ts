import { Facet } from '@codemirror/state'
import type { WrapMode } from '@/helpers/editor_preferences'

/** Localized texts used inside the editor (completions, widgets). */
export interface EditorLabels {
  copyCode: string
  codeCopied: string
  createNote: (title: string) => string
  slash: Record<string, string>
  alerts: Record<string, string>
  /** Sizes offered next to an attachment image (`size` names the group). */
  image: { size: string; small: string; medium: string; large: string; original: string }
}

export const wrapModeFacet = Facet.define<WrapMode, WrapMode>({
  combine: (values) => values.at(-1) ?? 'smart',
})

export const editorLabelsFacet = Facet.define<EditorLabels, EditorLabels | null>({
  combine: (values) => values.at(-1) ?? null,
})
