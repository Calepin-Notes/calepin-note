// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { EditorSelection, EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { PluginNote } from '@/plugins/api'
import { renderMarkdown } from '@/markdown/renderer'
import { previewTestLabels } from '@/markdown/test_labels'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { noticeOf } from '@/test/notices'
import { activateExample } from '@/test/plugins'
import activate from '../../../../examples/plugins/note-stats/main.js'
import { insertSnippet, snippets } from '../../../../examples/plugins/note-stats/snippets.js'
import { noteStats } from '../../../../examples/plugins/note-stats/stats.js'
import { texts } from '../../../../examples/plugins/note-stats/texts.js'

const owner = { id: 'note-stats', name: 'Statistiques' }
let views: EditorView[] = []

beforeEach(() => {
  setActivePinia(createPinia())
})

afterEach(() => {
  for (const view of views) view.destroy()
  views = []
  Reflect.deleteProperty(navigator, 'clipboard')
  vi.restoreAllMocks()
})

function note(body: string): PluginNote {
  return { id: 'n1', title: 'Note', body, notebookId: 'b1', status: 'active', pinned: false }
}

function editor(doc: string, selection = EditorSelection.single(doc.length)): EditorView {
  const view = new EditorView({ state: EditorState.create({ doc, selection }), parent: document.body })
  views.push(view)
  return view
}

async function noticeText(): Promise<string | undefined> {
  await Promise.resolve()
  // After the plugin's name.
  return noticeOf('plugin')?.text.replace(/^[^:]+: /, '')
}

test('counts nothing in an empty note', () => {
  expect(noteStats('', 'fr')).toEqual({ words: 0, characters: 0, minutes: 0 })
})

test('does not count punctuation as words', () => {
  expect(noteStats('Hello, world! — fine?', 'en').words).toBe(3)
})

test('counts characters without the line breaks', () => {
  expect(noteStats('ab\ncd\r\n', 'en').characters).toBe(4)
})

test('ignores runs of spaces and Markdown marks between words', () => {
  expect(noteStats('# Title\n\n- one   two **three**', 'en').words).toBe(4)
})

test('rounds the reading time up', () => {
  expect(noteStats(Array.from({ length: 231 }, () => 'word').join(' '), 'en').minutes).toBe(2)
})

test('lists date, time, separator and task box snippets', () => {
  const list = snippets(texts('en'), 'en-US', new Date(2026, 11, 18, 9, 5))

  expect(list.map(({ id, text }) => [id, text])).toEqual([
    ['date', 'December 18, 2026'],
    ['time', expect.stringMatching(/^9:05\sAM$/)],
    ['separator', '\n\n---\n\n'],
    ['task', '- [ ] '],
  ])
  expect(list[0]?.label).toBe("Today's date · December 18, 2026")
})

test('inserts a separator that leaves the line above it a paragraph', () => {
  const separator = snippets(texts('en'), 'en', new Date()).find(({ id }) => id === 'separator')

  const html = renderMarkdown(`Some text${separator?.text}More`, { labels: previewTestLabels }).html

  expect(html).toContain('<hr')
  expect(html).not.toContain('<h2')
})

test('speaks English to a language it does not know', () => {
  expect(texts('de').copy).toBe('Copy the statistics')
})

test('inserts a snippet in place of the selection', () => {
  const view = editor('a b', EditorSelection.single(2, 3))

  insertSnippet(view, '- [ ] ')

  expect(view.state.doc.toString()).toBe('a - [ ] ')
  expect(view.state.selection.main.head).toBe(8)
})

test('adds a header button, a note action, a command, a palette source and a sidebar section', async () => {
  const registry = usePluginRegistryStore()

  await activateExample(activate, owner, 'fr')

  expect(registry.headerButtons.map(({ key, value }) => [key, value.label, value.icon])).toEqual([
    ['note-stats.stats', 'Statistiques de la note', 'hash'],
  ])
  expect(registry.noteActions.map(({ key }) => key)).toEqual(['note-stats.copy'])
  expect(registry.commands.map(({ id }) => id)).toEqual(['plugin.note-stats.show'])
  expect(registry.paletteSources.map(({ key, value }) => [key, value.name])).toEqual([
    ['note-stats.snippets', 'Extraits'],
  ])
  expect(registry.sidebarSections.map(({ key }) => key)).toEqual(['note-stats.snippets'])
})

test("tells the note's statistics from the header button", async () => {
  await activateExample(activate, owner, 'fr')

  usePluginRegistryStore().headerButtons[0]?.value.run(note('Bonjour le monde'))

  expect(await noticeText()).toBe('3 mots · 16 caractères · 1 min de lecture')
})

test('copies the statistics from the note action', async () => {
  const writeText = vi.fn(async () => undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  await activateExample(activate, owner, 'en')

  await usePluginRegistryStore().noteActions[0]?.value.run(note('one'))

  expect(writeText).toHaveBeenCalledWith('1 word · 3 characters · 1 min read')
  expect(await noticeText()).toBe('Statistics copied.')
})

test('tells the statistics of the text being edited, only while a note is open', async () => {
  const registry = usePluginRegistryStore()
  await activateExample(activate, owner, 'en')
  const [command] = registry.commands

  expect(command?.enabled?.()).toBe(false)

  registry.setEditorView(editor('two words'))
  command?.run()

  expect(command?.enabled?.()).toBe(true)
  expect(await noticeText()).toBe('2 words · 9 characters · 1 min read')
})

test('inserts the chosen snippet at the cursor', async () => {
  const registry = usePluginRegistryStore()
  await activateExample(activate, owner, 'en')
  const view = editor('Todo: ')
  registry.setEditorView(view)

  registry.sidebarSections[0]?.value.choose('task')

  expect(view.state.doc.toString()).toBe('Todo: - [ ] ')
})

test('asks to open a note when a snippet is chosen with none open', async () => {
  await activateExample(activate, owner, 'en')
  const source = usePluginRegistryStore().paletteSources[0]?.value

  expect(source?.items().map(({ id }) => id)).toEqual(['date', 'time', 'separator', 'task'])
  source?.choose('separator')

  expect(await noticeText()).toBe('Open a note first.')
})
