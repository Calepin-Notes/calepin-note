import { expect, test, vi } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import type { ExportFile, ExportLibrary } from '@calepin/shared'
import { buildNote, buildNoteTag, buildNotebook, buildTag } from '@/helpers/entities'
import type { ArchivedAttachment } from './attachment_files'
import { runArchiveJob } from './archive_jobs'
import { buildNoteFile, htmlContent, type AttachmentReader } from './exporter'

const ctx = (id: string) => ({ userId: 'u1', id, now: '2026-12-01T10:00:00.000Z' })

function library(): ExportLibrary {
  const work = buildNotebook(ctx('work'), { name: 'Work', parentId: null, position: 1 })
  const projects = buildNotebook(ctx('projects'), { name: 'Projects', parentId: 'work', position: 1 })
  const plan = buildNote(ctx('plan'), {
    notebookId: 'projects',
    title: 'Plan: "Q3"',
    body: '# Goals\r\n- ship\r\n',
  })
  const trashed = {
    ...buildNote(ctx('old'), { notebookId: 'work', title: 'Old' }),
    trashed_at: '2026-12-02T00:00:00.000Z',
  }
  return {
    notebooks: [work, projects],
    notes: [plan, trashed],
    tags: [buildTag(ctx('t1'), 'idea', 'mint')],
    noteTags: [buildNoteTag(ctx('l1'), 'plan', 't1')],
  }
}

const fakeHtml = async (file: ExportFile) => `<html>${file.note.title}</html>`

const noAttachments = async () => new Map<string, ArchivedAttachment>()

function unzipText(data: Uint8Array): Record<string, string> {
  return Object.fromEntries(Object.entries(unzipSync(data)).map(([path, bytes]) => [path, strFromU8(bytes)]))
}

function markdownArchive(source: ExportLibrary, readAttachments: AttachmentReader = noAttachments) {
  return runArchiveJob({ kind: 'markdown', library: source, rootNotebookId: null }, readAttachments)
}

test('builds the full Markdown archive without trashed notes', async () => {
  const files = unzipText((await markdownArchive(library())).data)
  expect(Object.keys(files).toSorted()).toEqual(['Work/', 'Work/Projects/', 'Work/Projects/Plan- -Q3-.md'])
  expect(files['Work/Projects/Plan- -Q3-.md']).toContain('id: "plan"')
})

test('lays a notebook out as HTML files through the renderer', async () => {
  const content = await htmlContent(library(), { rootNotebookId: 'projects', renderHtml: fakeHtml })

  expect(content.folders).toEqual(['Projects'])
  expect(content.files).toMatchObject([
    { path: 'Projects/Plan- -Q3-.html', content: '<html>Plan: "Q3"</html>' },
  ])
  expect(content.missingImages).toBe(0)
})

test('tells the progress and pauses before each HTML note', async () => {
  const base = library()
  const [plan] = base.notes
  const notes = ['a', 'b', 'c'].flatMap((id) => (plan ? [{ ...plan, id, title: id }] : []))
  const steps: string[] = []

  await htmlContent(
    { ...base, notes },
    {
      rootNotebookId: null,
      renderHtml: async (file) => {
        steps.push(`render ${file.note.title}`)
        return ''
      },
      onProgress: (done, total) => steps.push(`${done}/${total}`),
      pace: async () => {
        steps.push('pause')
      },
    }
  )

  expect(steps).toEqual(['0/3', 'pause', 'render a', '1/3', 'pause', 'render b', '2/3', 'pause', 'render c'])
})

test('builds one note as a Markdown file named after its title', async () => {
  const file = await buildNoteFile(library(), 'plan', { format: 'markdown', renderHtml: fakeHtml })
  expect(file?.fileName).toBe('Plan- -Q3-.md')
  expect(file?.content).toContain('notebook:\n  - "Work"\n  - "Projects"\n')
})

test('builds one note as an HTML file', async () => {
  const file = await buildNoteFile(library(), 'plan', { format: 'html', renderHtml: fakeHtml })
  expect(file).toEqual({ fileName: 'Plan- -Q3-.html', content: '<html>Plan: "Q3"</html>' })
})

test('returns null for a trashed or unknown note', async () => {
  expect(await buildNoteFile(library(), 'old', { format: 'markdown', renderHtml: fakeHtml })).toBeNull()
  expect(await buildNoteFile(library(), 'nope', { format: 'markdown', renderHtml: fakeHtml })).toBeNull()
})

test('still exports a note last updated at 1970 (device clock reset)', async () => {
  const base = library()
  const plan = base.notes[0] ?? buildNote(ctx('x'), { notebookId: 'x' })
  const reset = { ...plan, updated_at: '1970-01-01T00:00:00.000Z' }

  const files = unzipText((await markdownArchive({ ...base, notes: [reset] })).data)

  expect(files['Work/Projects/Plan- -Q3-.md']).toContain('# Goals')
})

const catId = '0190c0de-0000-7000-8000-000000000001'
const goneId = '0190c0de-0000-7000-8000-000000000002'
const catBytes = new Uint8Array([0x89, 0x50, 0x00, 0xff])

function illustrated(body: string): ExportLibrary {
  const base = library()
  return { ...base, notes: base.notes.map((note) => ({ ...note, body })) }
}

test('adds the images of the notes and links to them by a relative path', async () => {
  const readAttachments = vi.fn(async () => new Map([[catId, { filename: 'my cat.png', bytes: catBytes }]]))

  const archive = await markdownArchive(illustrated(`![w:320 cat](attachment:${catId})`), readAttachments)

  const files = unzipSync(archive.data)
  expect(files[`attachments/${catId}/my cat.png`]).toEqual(catBytes)
  const note = strFromU8(files['Work/Projects/Plan- -Q3-.md'] ?? new Uint8Array())
  expect(note.endsWith(`\n![w:320 cat](../../attachments/${catId}/my%20cat.png)`)).toBe(true)
  expect(archive.missingImages).toBe(0)
  // The trashed note shows the same image: only what is exported is read, once.
  expect(readAttachments).toHaveBeenCalledExactlyOnceWith([catId])
})

test('counts the images without a file and keeps their link', async () => {
  const archive = await markdownArchive(illustrated(`![gone](attachment:${goneId})`))

  expect(archive.missingImages).toBe(1)
  expect(unzipText(archive.data)['Work/Projects/Plan- -Q3-.md']).toContain(`![gone](attachment:${goneId})`)
})
