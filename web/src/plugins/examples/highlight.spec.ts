// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { EditorSelection, EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { markdown } from '@codemirror/lang-markdown'
import { renderMarkdown } from '@/markdown/renderer'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { activateExample, testCodeMirror } from '@/test/plugins'
import activate from '../../../../examples/plugins/highlight/main.js'
import { highlightDecorations, wrapSelection } from '../../../../examples/plugins/highlight/editor.js'
import { highlightRule } from '../../../../examples/plugins/highlight/markdown.js'
import { previewTestLabels } from '@/markdown/test_labels'

let views: EditorView[] = []

beforeEach(() => {
  setActivePinia(createPinia())
})

afterEach(() => {
  for (const view of views) view.destroy()
  views = []
})

function render(source: string): string {
  const owner = { id: 'highlight', name: 'Surligneur' }
  const plugins = { rules: [{ owner, rule: highlightRule }], report: () => undefined }
  return renderMarkdown(source, { labels: previewTestLabels, plugins }).html
}

function editor(doc: string, selection = EditorSelection.single(0)): EditorView {
  const extensions = [markdown(), highlightDecorations(testCodeMirror)]
  const view = new EditorView({
    state: EditorState.create({ doc, selection, extensions }),
    parent: document.body,
  })
  views.push(view)
  return view
}

test('renders ==text== as a mark, its inside parsed as Markdown', () => {
  expect(render('a ==b **c**== d')).toContain('<mark>b <strong>c</strong></mark>')
})

test.each([['== a =='], ['===='], ['\\==a=='], ['`==a==`'], ['==a\nb==']])('leaves %j unmarked', (source) => {
  expect(render(source)).not.toContain('<mark>')
})

test('colours each ==text== of the editor', () => {
  const view = editor('x ==one== y ==two==')

  expect(
    [...view.contentDOM.querySelectorAll('.cm-plugin-highlight')].map((node) => node.textContent)
  ).toEqual(['==one==', '==two=='])
})

test('leaves ==text== in code uncoloured, like the preview', () => {
  const view = editor('`==a==` ==b==\n\n```\n==c==\n```\n\n    ==d==')

  expect(
    [...view.contentDOM.querySelectorAll('.cm-plugin-highlight')].map((node) => node.textContent)
  ).toEqual(['==b=='])
})

test('wraps the selection in marks, keeping it selected', () => {
  const view = editor('a word', EditorSelection.single(2, 6))

  wrapSelection(view, testCodeMirror)

  expect(view.state.doc.toString()).toBe('a ==word==')
  expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe('word')
})

test('takes the marks off a selection already highlighted', () => {
  const view = editor('a ==word==', EditorSelection.single(4, 8))

  wrapSelection(view, testCodeMirror)

  expect(view.state.doc.toString()).toBe('a word')
  expect(view.state.selection.main).toMatchObject({ from: 2, to: 6 })
})

test('takes the marks off a selection that includes them', () => {
  const view = editor('a ==word==', EditorSelection.single(2, 10))

  wrapSelection(view, testCodeMirror)

  expect(view.state.doc.toString()).toBe('a word')
})

test('puts the cursor between new marks when nothing is selected', () => {
  const view = editor('a ', EditorSelection.single(2))

  wrapSelection(view, testCodeMirror)

  expect(view.state.doc.toString()).toBe('a ====')
  expect(view.state.selection.main.head).toBe(4)
})

test('registers its rule, its editor extension and its command', async () => {
  const registry = usePluginRegistryStore()

  await activateExample(activate, { id: 'highlight', name: 'Surligneur' }, 'fr')

  expect(registry.markdown?.rules).toHaveLength(1)
  expect(registry.extensions).toHaveLength(1)
  expect(registry.commands.map(({ id, text, bindings }) => ({ id, text, bindings }))).toEqual([
    { id: 'plugin.highlight.wrap', text: 'Surligner la sélection', bindings: ['mod+shift+h'] },
  ])
})

test('offers its command only while a note is open, and highlights there', async () => {
  const registry = usePluginRegistryStore()
  await activateExample(activate, { id: 'highlight', name: 'Surligneur' }, 'en')
  const [command] = registry.commands

  expect(command?.enabled?.()).toBe(false)

  const view = editor('word', EditorSelection.single(0, 4))
  registry.setEditorView(view)
  command?.run()

  expect(command?.enabled?.()).toBe(true)
  expect(view.state.doc.toString()).toBe('==word==')
})
