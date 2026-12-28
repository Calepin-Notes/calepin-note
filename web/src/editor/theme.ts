import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import type { Extension } from '@codemirror/state'

/** Left bar of an alert, as in the preview: half cocoa, a pastel alone is under 3:1 on the page. */
const alertBar = (pastel: 'lavender' | 'mint' | 'sun') =>
  `color-mix(in srgb, var(--color-${pastel}) 50%, var(--color-cocoa))`

/**
 * Editor look, from the design tokens (CSS variables), so a future theme
 * only redefines variables (SPEC §8 bis).
 */
const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: 'var(--text-ui)',
    color: 'var(--color-cocoa)',
    backgroundColor: 'transparent',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'var(--font-mono)',
    lineHeight: '1.6',
    paddingLeft: 'var(--reading-inset, 0px)',
  },
  '.cm-content': {
    padding: '0.5rem 0',
    caretColor: 'var(--color-coral)',
    maxWidth: 'var(--reading-width, none)',
    margin: '0 auto 0 0',
  },
  // CodeMirror's own start padding (6px) goes where the text shares its left edge with the note's title.
  '.cm-line': { paddingLeft: 'var(--reading-line-start, 6px)' },
  // The line numbers stand in the margin: 3rem of it, or what there is, so the text stays in place.
  '.cm-scroller:has(> .cm-gutters)': { paddingLeft: 'max(0px, var(--reading-inset, 0px) - 3rem)' },
  '.cm-gutters': {
    justifyContent: 'flex-end',
    minWidth: 'min(3rem, var(--reading-inset, 0px))',
    paddingRight: 'calc(6px - var(--reading-line-start, 6px))',
    backgroundColor: 'transparent',
    border: 'none',
    color: 'var(--color-cocoa-soft)',
  },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--color-cocoa)' },
  // As specific as CodeMirror's light base rule, which would win otherwise.
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection':
    {
      background: 'color-mix(in srgb, var(--color-sun) 45%, transparent)',
    },
  // CodeMirror's base theme is light: its panels, fields and marks follow the tokens instead.
  '.cm-panels': { backgroundColor: 'var(--color-butter)', color: 'var(--color-cocoa)' },
  '.cm-panels-top': { borderBottom: '1px solid var(--color-outline)' },
  '.cm-panels-bottom': { borderTop: '1px solid var(--color-outline)' },
  '.cm-textfield': {
    backgroundColor: 'var(--color-white)',
    border: '1px solid var(--color-outline)',
    borderRadius: 'var(--radius-control)',
  },
  '.cm-button': {
    backgroundImage: 'none',
    backgroundColor: 'var(--color-white)',
    border: '1px solid var(--color-outline)',
    borderRadius: 'var(--radius-control)',
    color: 'var(--color-cocoa)',
  },
  '.cm-searchMatch-selected': { backgroundColor: 'color-mix(in srgb, var(--color-coral) 40%, transparent)' },
  '.cm-snippetField': { backgroundColor: 'color-mix(in srgb, var(--color-lavender) 50%, transparent)' },
  '.cm-specialChar': { color: 'var(--color-coral-deep)' },
  // No negative margin: the caret of a line's start would be cut at the edge of the pane.
  '.cm-cursor': { borderLeftColor: 'var(--color-coral)', marginLeft: '0' },
  '.cm-nowrap': { whiteSpace: 'pre' },
  '.cm-task-done': { textDecoration: 'line-through', color: 'var(--color-cocoa-soft)' },
  '.cm-alert': { borderLeft: '4px solid var(--alert-bar)', paddingLeft: '0.75rem' },
  '.cm-alert-note': { '--alert-bar': alertBar('lavender') },
  '.cm-alert-tip': { '--alert-bar': alertBar('mint') },
  '.cm-alert-important': { '--alert-bar': alertBar('lavender') },
  '.cm-alert-warning': { '--alert-bar': alertBar('sun') },
  '.cm-alert-caution': { '--alert-bar': 'var(--color-coral)' },
  '.cm-code-copy': {
    marginLeft: '0.5rem',
    padding: '0.125rem',
    borderRadius: 'var(--radius-tile)',
    color: 'var(--color-cocoa-soft)',
    verticalAlign: 'middle',
    cursor: 'pointer',
  },
  '.cm-code-copy:hover': { color: 'var(--color-cocoa)', backgroundColor: 'var(--color-butter)' },
  '.cm-tooltip': {
    border: '1px solid var(--color-outline)',
    borderRadius: 'var(--radius-control)',
    boxShadow: 'var(--shadow-float)',
    backgroundColor: 'var(--color-white)',
    color: 'var(--color-cocoa)',
  },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    backgroundColor: 'var(--color-butter)',
    color: 'var(--color-cocoa)',
  },
  '.cm-note-preview': {
    whiteSpace: 'pre-wrap',
    maxWidth: '22rem',
    maxHeight: '12rem',
    overflow: 'hidden',
    fontSize: '0.8rem',
  },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb, var(--color-sun) 50%, transparent)' },
  // A match may hold links or keywords: accent text is under 4.5:1 on it in several themes.
  '.cm-searchMatch, .cm-searchMatch *': { color: 'var(--color-cocoa)' },
})

const markdownHighlight = HighlightStyle.define([
  { tag: tags.heading1, fontWeight: '800', fontSize: '1.4em' },
  { tag: tags.heading2, fontWeight: '800', fontSize: '1.2em' },
  { tag: [tags.heading3, tags.heading4, tags.heading5, tags.heading6], fontWeight: '700' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: [tags.link, tags.url], color: 'var(--color-coral-deep)' },
  { tag: [tags.processingInstruction, tags.meta, tags.contentSeparator], color: 'var(--color-cocoa-soft)' },
  { tag: tags.monospace, backgroundColor: 'var(--color-butter)', borderRadius: '4px' },
  { tag: tags.quote, color: 'var(--color-cocoa-soft)' },
  { tag: [tags.keyword, tags.operatorKeyword], color: 'var(--color-coral-deep)' },
  {
    tag: [tags.string, tags.special(tags.string)],
    color: 'color-mix(in srgb, var(--color-mint) 35%, var(--color-cocoa))',
  },
  { tag: tags.comment, color: 'var(--color-cocoa-soft)', fontStyle: 'italic' },
  {
    tag: [tags.number, tags.bool, tags.atom],
    color: 'color-mix(in srgb, var(--color-lavender) 40%, var(--color-cocoa))',
  },
])

export function editorLook(): Extension {
  return [editorTheme, syntaxHighlighting(markdownHighlight)]
}
