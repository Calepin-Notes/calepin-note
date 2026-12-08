import { expect, test } from 'vitest'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import type { Decoration } from '@codemirror/view'
import { markdownDecorations } from './decorations'
import { markdownSupport } from './markdown_support'
import { wrapModeFacet } from './facets'
import type { WrapMode } from '@/helpers/editor_preferences'

function decorate(doc: string, { cursor = 0, wrap = 'smart' as WrapMode } = {}) {
  const state = EditorState.create({
    doc,
    selection: { anchor: cursor },
    extensions: [markdownSupport(), wrapModeFacet.of(wrap)],
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  const found: { from: number; className: string }[] = []
  markdownDecorations(state, [{ from: 0, to: state.doc.length }]).between(0, state.doc.length, (from, _to, value: Decoration) => {
    const spec = value.spec as { class?: string; widget?: unknown }
    found.push({ from, className: spec.class ?? (spec.widget ? 'widget' : '') })
  })
  return found
}

test('colors every line of an alert', () => {
  expect(decorate('> [!WARNING]\n> Careful')).toEqual([
    { from: 0, className: 'cm-alert cm-alert-warning' },
    { from: 13, className: 'cm-alert cm-alert-warning' },
  ])
})

test('ignores plain quotes', () => {
  expect(decorate('> just a quote')).toEqual([])
})

test('strikes through checked tasks only', () => {
  expect(decorate('- [x] done\n- [ ] todo')).toEqual([{ from: 5, className: 'cm-task-done' }])
})

test('adds a copy button to code blocks', () => {
  expect(decorate('```js\nx\n```', { cursor: 0, wrap: 'all' })).toEqual([{ from: 5, className: 'widget' }])
})

test('smart wrap keeps the block under the cursor unwrapped', () => {
  const doc = 'text\n\n| a |\n| - |'
  expect(decorate(doc, { cursor: 0 })).toEqual([])
  expect(decorate(doc, { cursor: 8 }).map(({ className }) => className)).toEqual(['cm-nowrap', 'cm-nowrap'])
})

test('prose wrap never wraps tables and code', () => {
  const doc = 'text\n\n| a |\n| - |'
  expect(decorate(doc, { cursor: 0, wrap: 'prose' })).toHaveLength(2)
  expect(decorate(doc, { cursor: 8, wrap: 'all' })).toEqual([])
})
