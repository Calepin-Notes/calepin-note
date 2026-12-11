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
  /** Formats offered next to a pasted web address (`label` names the group). */
  urlPaste: { label: string; titled: string; bare: string; autolink: string }
  /** Ghost text of the AI assistant: shown while it writes, and read out once the proposal is ready. */
  assistant: { loading: string; ready: (proposal: string) => string }
}

export const wrapModeFacet = Facet.define<WrapMode, WrapMode>({
  combine: (values) => values.at(-1) ?? 'smart',
})

export const editorLabelsFacet = Facet.define<EditorLabels, EditorLabels | null>({
  combine: (values) => values.at(-1) ?? null,
})
