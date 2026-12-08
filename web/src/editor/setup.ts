import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import {
  crosshairCursor,
  drawSelection,
  dropCursor,
  EditorView,
  keymap,
  lineNumbers,
  rectangularSelection,
  type ViewUpdate,
} from '@codemirror/view'
import type { WrapMode } from '@/helpers/editor_preferences'
import { alertCompletions, emojiCompletions, languageCompletions, slashCompletions } from './completions'
import { markdownDecorationsPlugin } from './decorations'
import { editorLabelsFacet, wrapModeFacet, type EditorLabels } from './facets'
import { toggleBold, toggleItalic } from './formatting'
import { cycleCase, joinSelectedLines, sortSelectedLines } from './line_commands'
import { listEditing } from './lists'
import { markdownSupport } from './markdown_support'
import { noteLinkCompletions, noteLinkProviderFacet, type NoteLinkProvider } from './note_link_completion'
import { linkPaste } from './paste'
import { editorLook } from './theme'

/**
 * Everything the note editor is made of (SPEC §8.2). Read-only state, line
 * numbers and wrap mode sit in compartments so they change without
 * recreating the editor.
 */
export interface EditorSetup {
  labels: EditorLabels
  ariaLabel: string
  locale: () => string
  links: NoteLinkProvider
  onUpdate: (update: ViewUpdate) => void
}

export interface EditorOptions {
  readOnly: boolean
  lineNumbers: boolean
  wrap: WrapMode
}

export const compartments = {
  readOnly: new Compartment(),
  lineNumbers: new Compartment(),
  wrap: new Compartment(),
  labels: new Compartment(),
}

export function readOnlyExtension(readOnly: boolean): Extension {
  return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]
}

export function lineNumbersExtension(show: boolean): Extension {
  return show ? lineNumbers() : []
}

function editorKeymap(setup: EditorSetup): Extension {
  return keymap.of([
    { key: 'Mod-b', run: toggleBold },
    { key: 'Mod-i', run: toggleItalic },
    { key: 'Mod-Alt-j', run: joinSelectedLines },
    { key: 'Mod-Alt-s', run: sortSelectedLines(setup.locale) },
    { key: 'Mod-Alt-u', run: cycleCase(setup.locale) },
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...searchKeymap,
    ...historyKeymap,
    ...completionKeymap,
  ])
}

/** Texts that follow the app's language: reconfigured when it changes. */
export function labelsExtension(labels: EditorLabels, ariaLabel: string): Extension {
  return [
    editorLabelsFacet.of(labels),
    // Alt+F10 reaches the formatting and table toolbars (WAI-ARIA toolbar pattern).
    EditorView.contentAttributes.of({ spellcheck: 'true', 'aria-label': ariaLabel, 'aria-keyshortcuts': 'Alt+F10' }),
  ]
}

export function editorExtensions(setup: EditorSetup, options: EditorOptions): Extension[] {
  return [
    markdownSupport(),
    editorLook(),
    history(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    rectangularSelection(),
    crosshairCursor(),
    highlightSelectionMatches(),
    closeBrackets(),
    autocompletion({
      override: [slashCompletions, emojiCompletions, languageCompletions, alertCompletions, noteLinkCompletions],
    }),
    listEditing(),
    editorKeymap(setup),
    linkPaste,
    markdownDecorationsPlugin,
    EditorView.lineWrapping,
    compartments.labels.of(labelsExtension(setup.labels, setup.ariaLabel)),
    noteLinkProviderFacet.of(setup.links),
    EditorView.updateListener.of(setup.onUpdate),
    compartments.readOnly.of(readOnlyExtension(options.readOnly)),
    compartments.lineNumbers.of(lineNumbersExtension(options.lineNumbers)),
    compartments.wrap.of(wrapModeFacet.of(options.wrap)),
  ]
}
