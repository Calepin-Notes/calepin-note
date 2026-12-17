import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete'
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
  type KeyBinding,
  rectangularSelection,
  type ViewUpdate,
} from '@codemirror/view'
import type { WrapMode } from '@/helpers/editor_preferences'
import { assistant, assistantEnabledExtension } from './assistant'
import { imageInserterFacet, imageTransfer, type ImageInserter } from './attachments'
import { alertCompletions, emojiCompletions, languageCompletions, slashCompletions } from './completions'
import { markdownDecorationsPlugin } from './decorations'
import { imageSizeActions } from './image_size'
import { editorLabelsFacet, wrapModeFacet, type EditorLabels } from './facets'
import { listEditing } from './lists'
import { markdownSupport } from './markdown_support'
import { noteLinkCompletions, noteLinkProviderFacet, type NoteLinkProvider } from './note_link_completion'
import { linkPaste } from './paste'
import { editorLook } from './theme'
import { urlPaste, urlTitlesExtension, type UrlTitleFetcher } from './url_paste'

/**
 * Everything the note editor is made of (SPEC §8.2). Read-only state, line
 * numbers and wrap mode sit in compartments so they change without
 * recreating the editor.
 */
export interface EditorSetup {
  labels: EditorLabels
  ariaLabel: string
  links: NoteLinkProvider
  /** Customisable shortcuts (SPEC §8.9), see `editorKeyBindings`. */
  keyBindings: readonly KeyBinding[]
  onUpdate: (update: ViewUpdate) => void
  /** Stores image files as attachments and returns their Markdown references (paste, drop, `/image`). */
  insertImages?: ImageInserter
  /** Reads the title of the page behind a pasted address (never throws). */
  fetchUrlTitle?: UrlTitleFetcher
  /** Extensions of the desktop app's plugins (#211), after the app's own. */
  pluginExtensions?: readonly Extension[]
}

export interface EditorOptions {
  readOnly: boolean
  lineNumbers: boolean
  wrap: WrapMode
  /** Look up the title of pasted web addresses (a device setting, on unless set to false). */
  fetchUrlTitles?: boolean
  /** The AI assistant can be used (switched on and configured on this device). */
  assistant?: boolean
}

export const compartments = {
  readOnly: new Compartment(),
  lineNumbers: new Compartment(),
  wrap: new Compartment(),
  labels: new Compartment(),
  shortcuts: new Compartment(),
  urlTitles: new Compartment(),
  assistant: new Compartment(),
  plugins: new Compartment(),
}

export function readOnlyExtension(readOnly: boolean): Extension {
  return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]
}

export function lineNumbersExtension(show: boolean): Extension {
  return show ? lineNumbers() : []
}

/** The user's shortcuts, reconfigured when they change; ahead of the built-in keys. */
export function shortcutsExtension(bindings: readonly KeyBinding[]): Extension {
  return keymap.of(bindings)
}

function editorKeymap(): Extension {
  return keymap.of([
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
    EditorView.contentAttributes.of({
      spellcheck: 'true',
      'aria-label': ariaLabel,
      'aria-keyshortcuts': 'Alt+F10',
      // Already in the tab order as an editable region; the explicit tabindex
      // tells checkers its scroll container holds focusable content (axe
      // `scrollable-region-focusable`), so it can be scrolled from the keyboard.
      tabindex: '0',
    }),
  ]
}

/** The title lookup, unless the setting turns it off or the app gave none. */
export function urlTitleFetcherOf(
  setup: Pick<EditorSetup, 'fetchUrlTitle'>,
  options: Pick<EditorOptions, 'fetchUrlTitles'>
): UrlTitleFetcher | null {
  return options.fetchUrlTitles === false ? null : (setup.fetchUrlTitle ?? null)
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
      override: [
        slashCompletions,
        emojiCompletions,
        languageCompletions,
        alertCompletions,
        noteLinkCompletions,
      ],
    }),
    listEditing(),
    compartments.shortcuts.of(shortcutsExtension(setup.keyBindings)),
    editorKeymap(),
    linkPaste,
    urlPaste(),
    compartments.urlTitles.of(urlTitlesExtension(urlTitleFetcherOf(setup, options))),
    assistant(),
    compartments.assistant.of(assistantEnabledExtension(options.assistant)),
    setup.insertImages ? imageInserterFacet.of(setup.insertImages) : [],
    imageTransfer,
    imageSizeActions(),
    markdownDecorationsPlugin,
    EditorView.lineWrapping,
    compartments.labels.of(labelsExtension(setup.labels, setup.ariaLabel)),
    noteLinkProviderFacet.of(setup.links),
    EditorView.updateListener.of(setup.onUpdate),
    compartments.readOnly.of(readOnlyExtension(options.readOnly)),
    compartments.lineNumbers.of(lineNumbersExtension(options.lineNumbers)),
    compartments.wrap.of(wrapModeFacet.of(options.wrap)),
    compartments.plugins.of(setup.pluginExtensions ?? []),
  ]
}
