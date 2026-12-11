import { expect, test, vi } from 'vitest'
import {
  autocompletion,
  CompletionContext,
  completionStatus,
  type Completion,
} from '@codemirror/autocomplete'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  alertCompletions,
  emojiCompletions,
  languageCompletions,
  openSlashMenu,
  slashCompletions,
} from './completions'
import { imageInserterFacet } from './attachments'
import { editorLabelsFacet, type EditorLabels } from './facets'
import { noteLinkCompletions, noteLinkProviderFacet, type NoteLinkProvider } from './note_link_completion'

const labels: EditorLabels = {
  copyCode: 'Copy',
  codeCopied: 'Copied',
  createNote: (title) => `Create “${title}”`,
  slash: { h1: 'heading-1', task: 'task', image: 'image' },
  image: { size: 'Size', small: 'Small', medium: 'Medium', large: 'Large', original: 'Original' },
  urlPaste: {
    label: 'Link format',
    titled: 'Link with title',
    bare: 'Address only',
    autolink: 'In angle brackets',
  },
  assistant: { loading: 'Writing…', ready: (proposal) => `Proposal ready: ${proposal}` },
  alerts: { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' },
}

const notes = [
  { id: 'n1', title: 'Plan', updated_at: '2026-01-02', trashed_at: null },
  { id: 'n2', title: 'Planning', updated_at: '2026-01-01', trashed_at: null },
]
const bodies: Record<string, string> = { n1: '# Goals\n## Budget\nline 3', n2: 'x' }

function contextAt(doc: string, provider?: NoteLinkProvider) {
  const state = EditorState.create({
    doc,
    selection: { anchor: doc.length },
    extensions: [editorLabelsFacet.of(labels), provider ? noteLinkProviderFacet.of(provider) : []],
  })
  return new CompletionContext(state, doc.length, false)
}

function applyOption(doc: string, option: Completion | undefined, from: number) {
  const view = new EditorView({ doc, selection: { anchor: doc.length } })
  if (typeof option?.apply === 'function') option.apply(view, option, from, doc.length)
  const text = view.state.doc.toString()
  view.destroy()
  return text
}

test('offers slash commands only on an otherwise empty line', () => {
  expect(slashCompletions(contextAt('text /'))).toBeNull()
  const result = slashCompletions(contextAt('  /'))
  expect(result?.from).toBe(2)
  expect(result?.options.map(({ label }) => label)).toContain('/task')
})

test('a slash command replaces the slash with its markup', () => {
  const result = slashCompletions(contextAt('/'))
  const task = result?.options.find(({ label }) => label === '/task')
  expect(applyOption('/', task, 0)).toBe('- [ ] ')
})

test('the image command leaves an empty image without attachment support', () => {
  const result = slashCompletions(contextAt('/'))
  const image = result?.options.find(({ label }) => label === '/image')

  expect(applyOption('/', image, 0)).toBe('![]()')
})

test('the image command opens the file picker and writes the stored references', async () => {
  const file = new File(['x'], 'cat.png', { type: 'image/png' })
  const inserter = vi.fn(async () => ['![cat](attachment:1)'])
  const view = new EditorView({
    doc: '/',
    selection: { anchor: 1 },
    extensions: [editorLabelsFacet.of(labels), imageInserterFacet.of(inserter)],
  })
  const image = slashCompletions(new CompletionContext(view.state, 1, false))?.options.find(
    ({ label }) => label === '/image'
  )
  const input = document.createElement('input')
  const createElement = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) =>
    tag === 'input' ? input : createElement(tag)
  )
  vi.spyOn(input, 'click').mockImplementation(() => undefined)
  Object.defineProperty(input, 'files', { value: [file] })

  if (typeof image?.apply === 'function') image.apply(view, image, 0, 1)
  expect(view.state.doc.toString()).toBe('')
  input.dispatchEvent(new Event('change'))

  await vi.waitFor(() => expect(view.state.doc.toString()).toBe('![cat](attachment:1)'))
  expect(inserter).toHaveBeenCalledWith([file])
  vi.restoreAllMocks()
  view.destroy()
})

function slashView(doc: string, anchor: number, head = anchor): EditorView {
  return new EditorView({
    doc,
    selection: { anchor, head },
    extensions: [editorLabelsFacet.of(labels), autocompletion({ override: [slashCompletions] })],
  })
}

test('opens the slash menu on an empty line', () => {
  const view = slashView('', 0)

  openSlashMenu(view)

  expect(view.state.doc.toString()).toBe('/')
  expect(view.state.selection.main.head).toBe(1)
  expect(completionStatus(view.state)).not.toBeNull()
  view.destroy()
})

test('opens the slash menu on a new line after text', () => {
  const view = slashView('Some text', 9)

  openSlashMenu(view)

  expect(view.state.doc.toString()).toBe('Some text\n/')
  expect(slashCompletions(new CompletionContext(view.state, view.state.doc.length, false))).not.toBeNull()
  view.destroy()
})

test('opens the slash menu after a selection without replacing the selected text', () => {
  const view = slashView('Some text', 0, 9)

  openSlashMenu(view)

  expect(view.state.doc.toString()).toBe('Some text\n/')
  expect(view.state.selection.main.empty).toBe(true)
  expect(view.state.selection.main.head).toBe(11)
  view.destroy()
})

test('opens the slash menu at the head of a selection made backwards', () => {
  const view = slashView('Some text', 9, 0)

  openSlashMenu(view)

  expect(view.state.doc.toString()).toBe('/Some text')
  expect(view.state.selection.main.head).toBe(1)
  view.destroy()
})

test('suggests emoji after a colon and two characters', async () => {
  expect(await emojiCompletions(contextAt('time 10:30'))).toBeNull()
  const result = await emojiCompletions(contextAt('so :smil'))
  expect(result?.from).toBe(3)
  expect(result?.options[0]?.apply).toBe('😄')
})

test('suggests languages after three backticks', () => {
  expect(languageCompletions(contextAt('```'))).toBeNull()
  const result = languageCompletions(contextAt('```ty'))
  expect(result?.from).toBe(3)
  expect(result?.options.map(({ label }) => label)).toContain('typescript')
})

test('suggests alert types inside a quote', () => {
  const result = alertCompletions(contextAt('> [!w'))
  expect(result?.options.map(({ label }) => label)).toEqual([
    '[!NOTE]',
    '[!TIP]',
    '[!IMPORTANT]',
    '[!WARNING]',
    '[!CAUTION]',
  ])
  expect(applyOption('> [!w', result?.options[3], 2)).toBe('> [!WARNING]')
})

const provider = (): NoteLinkProvider => ({
  notes: () => notes,
  body: vi.fn(async (id: string) => bodies[id] ?? ''),
  create: vi.fn(() => 'new-id'),
  untitled: () => 'Untitled',
})

test('lists matching notes after [[ and inserts a link', async () => {
  const result = await noteLinkCompletions(contextAt('see [[pla', provider()))
  expect(result?.options.map(({ label }) => label)).toEqual(['Plan', 'Planning', 'Create “pla”'])
  expect(applyOption('see [[pla', result?.options[0], 4)).toBe('see [Plan](calepin://note/n1)')
})

test('links to a line range', async () => {
  const result = await noteLinkCompletions(contextAt('[[plan:3-5', provider()))
  expect(applyOption('[[plan:3-5', result?.options[0], 0)).toBe('[Plan](calepin://note/n1#L3-L5)')
})

test('lists the headings of a note after #', async () => {
  const result = await noteLinkCompletions(contextAt('[[plan#bud', provider()))
  expect(result?.options.map(({ label }) => label)).toEqual(['Plan › Budget'])
  expect(applyOption('[[plan#bud', result?.options[0], 0)).toBe('[Budget](calepin://note/n1#budget)')
})

test('offers to create a missing note and links it at once', async () => {
  const links = provider()
  const result = await noteLinkCompletions(contextAt('[[Ideas', links))
  const create = result?.options.at(-1)
  expect(create?.label).toBe('Create “Ideas”')
  const view = new EditorView({ doc: '[[Ideas]]', selection: { anchor: 7 } })

  if (typeof create?.apply === 'function') create.apply(view, create, 0, 7)

  expect(view.state.doc.toString()).toBe('[Ideas](calepin://note/new-id)')
  expect(links.create).toHaveBeenCalledWith('Ideas')
  view.destroy()
})

test('inserts nothing when the note cannot be created', async () => {
  const links = { ...provider(), create: vi.fn(() => null) }
  const create = (await noteLinkCompletions(contextAt('[[Ideas', links)))?.options.at(-1)
  const view = new EditorView({ doc: '[[Ideas', selection: { anchor: 7 } })

  if (typeof create?.apply === 'function') create.apply(view, create, 0, 7)

  expect(view.state.doc.toString()).toBe('[[Ideas')
  view.destroy()
})

test('does not offer creation for an existing title', async () => {
  const result = await noteLinkCompletions(contextAt('[[plan', provider()))
  expect(result?.options.map(({ label }) => label)).not.toContain('Create “plan”')
})

test('previews a note from its body, read only when the preview is shown', async () => {
  const links = provider()
  const option = (await noteLinkCompletions(contextAt('[[plan', links)))?.options[0]
  expect(links.body).not.toHaveBeenCalled()

  const info = typeof option?.info === 'function' ? await option.info(option) : null

  expect(links.body).toHaveBeenCalledWith('n1')
  expect((info as HTMLElement | null)?.textContent).toBe('# Goals\n## Budget\nline 3')
})
