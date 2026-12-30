import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { brand, parseGithubPermalink } from '@calepin/shared'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { eventually, storedNote } from '@/test/library'
import { noticeOf } from '@/test/notices'
import { saveGithubSnippet } from '@/db/github_snippets'
import { useLocalDatabase } from '@/db/session'
import { toGithubSnippetRow } from '@/helpers/github_snippets'
import { resetGithubSnippets } from '@/markdown/github_snippets'
import { useEditorStore } from '@/stores/editor'
import { useAttachmentsStore } from '@/stores/attachments'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import { useExport } from './useExport'

const downloads = vi.hoisted(() => [] as { blob: Blob; fileName: string }[])
vi.mock('@/helpers/download', () => ({
  downloadBlob: (blob: Blob, fileName: string) => downloads.push({ blob, fileName }),
}))

let inboxId: string

beforeEach(async () => {
  downloads.length = 0
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

async function noteIn(notebookId: string, title: string, body: string): Promise<string> {
  const notes = useNotesStore()
  const note = await notes.create(notebookId, { title })
  await notes.update(note.id, { body })
  await eventually(async () => expect((await storedNote(note.id))?.body).toBe(body))
  return note.id
}

async function lastZip(): Promise<Record<string, string>> {
  const bytes = new Uint8Array((await downloads.at(-1)?.blob.arrayBuffer()) ?? new ArrayBuffer(0))
  return Object.fromEntries(Object.entries(unzipSync(bytes)).map(([path, data]) => [path, strFromU8(data)]))
}

test('exports everything as a dated ZIP of Markdown files', async () => {
  const id = await noteIn(inboxId, 'Groceries', '- bread\n')
  await useTagsStore().addToNotes([id], 'home')
  const { exportAll } = withSetup(useExport).result

  await exportAll()

  expect(downloads[0]?.fileName).toMatch(new RegExp(`^${brand.slug}-export-\\d{4}-\\d{2}-\\d{2}\\.zip$`))
  expect(downloads[0]?.blob.type).toBe('application/zip')
  const file = (await lastZip())['Inbox/Groceries.md'] ?? ''
  expect(file).toContain('title: "Groceries"')
  expect(file).toContain('tags:\n  - "home"')
  expect(file.endsWith('\n- bread\n')).toBe(true)
  expect(noticeOf('export')?.text).toMatch(/^Export complete: /)
})

test('exports a notebook with its sub-notebooks', async () => {
  const notebooks = useNotebooksStore()
  const work = await notebooks.create({ name: 'Work', parentId: null })
  const projects = await notebooks.create({ name: 'Projects', parentId: work.id })
  await noteIn(projects.id, 'Roadmap', 'Q3')
  await noteIn(inboxId, 'Elsewhere', 'x')
  const { exportNotebook } = withSetup(useExport).result

  await exportNotebook(work.id, 'markdown')

  expect(downloads[0]?.fileName).toMatch(/^Work-\d{4}-\d{2}-\d{2}\.zip$/)
  expect(Object.keys(await lastZip()).toSorted()).toEqual([
    'Work/',
    'Work/Projects/',
    'Work/Projects/Roadmap.md',
  ])
})

test('exports a notebook as HTML files', async () => {
  const work = await useNotebooksStore().create({ name: 'Work', parentId: null })
  await noteIn(work.id, 'Roadmap', '**Q3**')
  await noteIn(work.id, 'Budget', 'Q4')
  const { exportNotebook } = withSetup(useExport).result

  await exportNotebook(work.id, 'html')

  const files = await lastZip()
  expect(Object.keys(files).toSorted()).toEqual(['Work/', 'Work/Budget.html', 'Work/Roadmap.html'])
  expect(files['Work/Roadmap.html']).toContain('<strong>Q3</strong>')
})

test('puts the images in the ZIP and says how many are missing', async () => {
  const [catId, goneId] = ['0190c0de-0000-7000-8000-000000000001', '0190c0de-0000-7000-8000-000000000002']
  await noteIn(inboxId, 'Photos', `![cat](attachment:${catId}) ![gone](attachment:${goneId})`)
  vi.spyOn(useAttachmentsStore(), 'archiveFiles').mockResolvedValue(
    new Map([[catId, { filename: 'cat.webp', bytes: new Uint8Array([1, 2, 3]) }]])
  )
  const { exportAll } = withSetup(useExport).result

  await exportAll()

  const files = await lastZip()
  expect(files['Inbox/Photos.md']).toContain(`![cat](../attachments/${catId}/cat.webp)`)
  expect(Object.keys(files)).toContain(`attachments/${catId}/cat.webp`)
  expect(noticeOf('export')).toMatchObject({
    text: expect.stringContaining('1 image is not in the archive'),
    duration: null,
  })
})

test('exports a note as Markdown', async () => {
  const id = await noteIn(inboxId, 'Plan', '# Plan\n')
  const { exportNote } = withSetup(useExport).result

  await exportNote(id, 'markdown')

  expect(downloads[0]?.fileName).toBe('Plan.md')
  expect(downloads[0]?.blob.type).toContain('text/markdown')
  expect(await downloads[0]?.blob.text()).toContain('notebook:\n  - "Inbox"\n')
})

test('exports a note as a standalone HTML document in the app language', async () => {
  const id = await noteIn(inboxId, '', '**bold**')
  const { exportNote } = withSetup(useExport).result

  await exportNote(id, 'html')

  expect(downloads[0]?.fileName).toBe('untitled.html')
  const html = (await downloads[0]?.blob.text()) ?? ''
  expect(html).toContain('<html lang="en">')
  expect(html).toContain('<title>Untitled</title>')
  expect(html).toContain('<strong>bold</strong>')
})

test('reports a failure when the note is gone', async () => {
  const { exportNote } = withSetup(useExport).result

  await exportNote('missing', 'markdown')

  expect(downloads).toEqual([])
  expect(noticeOf('export')?.tone).toBe('error')
})

test('an exported HTML note embeds its attachment images', async () => {
  const imageId = '0190c0de-0000-7000-8000-000000000001'
  const id = await noteIn(inboxId, 'Photos', `![my cat](attachment:${imageId})`)
  vi.spyOn(useAttachmentsStore(), 'dataUri').mockResolvedValue('data:image/webp;base64,QQ==')
  const { exportNote } = withSetup(useExport).result

  await exportNote(id, 'html')

  const html = (await downloads.at(-1)?.blob.text()) ?? ''
  expect(html).toContain('src="data:image/webp;base64,QQ=="')
  expect(html).toContain('alt="my cat"')
  expect(html).not.toContain('attachment:')
})

test('an exported HTML note embeds a cached GitHub snippet, unless the setting is off', async () => {
  resetGithubSnippets()
  const permalink = 'https://github.com/acme/tools/blob/main/a.ts#L5'
  const link = parseGithubPermalink(permalink)
  if (!link) throw new Error('link expected')
  const lines = { code: 'const a = 1', startLine: 5, endLine: 5, truncated: false }
  await saveGithubSnippet(useLocalDatabase(), toGithubSnippetRow(link, lines, new Date().toISOString()))
  // A first paragraph: happy-dom drops the first element DOMPurify returns.
  const id = await noteIn(inboxId, 'Code', `Intro\n\n${permalink}`)
  const { exportNote } = withSetup(useExport).result

  useEditorStore().setPreference('githubSnippets', false)
  await exportNote(id, 'html')
  const plain = (await downloads.at(-1)?.blob.text()) ?? ''

  useEditorStore().setPreference('githubSnippets', true)
  await exportNote(id, 'html')
  const embedded = (await downloads.at(-1)?.blob.text()) ?? ''

  expect(plain).not.toContain('<figure')
  expect(plain).not.toContain('a.ts · L5')
  expect(plain).toContain(`href="${permalink}"`)
  expect(embedded).toContain('<figure')
  expect(embedded).toContain('a.ts · L5')
})
