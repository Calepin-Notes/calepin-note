import { expect, test, vi } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import type { ExportFile, ExportLibrary } from '@calepin/shared'
import { buildNote, buildNoteTag, buildNotebook, buildTag } from '@/helpers/entities'
import type { ArchivedAttachment } from './attachment_files'
import { buildArchive, buildNoteFile } from './exporter'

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

type Request = Omit<Parameters<typeof buildArchive>[1], 'readAttachments'>

/** Texts of an archive without images. */
async function archived(source: ExportLibrary, request: Request): Promise<Record<string, string>> {
  return unzipText((await buildArchive(source, { ...request, readAttachments: noAttachments })).data)
}

test('builds the full Markdown archive without trashed notes', async () => {
  const files = await archived(library(), { format: 'markdown', renderHtml: fakeHtml })
  expect(Object.keys(files).toSorted()).toEqual(['Work/', 'Work/Projects/', 'Work/Projects/Plan- -Q3-.md'])
  expect(files['Work/Projects/Plan- -Q3-.md']).toContain('id: "plan"')
})

test('builds a notebook archive of HTML files through the renderer', async () => {
  const files = await archived(library(), {
    format: 'html',
    rootNotebookId: 'projects',
    renderHtml: fakeHtml,
  })
  expect(files).toEqual({ 'Projects/': '', 'Projects/Plan- -Q3-.html': '<html>Plan: "Q3"</html>' })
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

  const files = await archived({ ...base, notes: [reset] }, { format: 'markdown', renderHtml: fakeHtml })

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

  const archive = await buildArchive(illustrated(`![w:320 cat](attachment:${catId})`), {
    format: 'markdown',
    renderHtml: fakeHtml,
    readAttachments,
  })

  const files = unzipSync(archive.data)
  expect(files[`attachments/${catId}/my cat.png`]).toEqual(catBytes)
  const note = strFromU8(files['Work/Projects/Plan- -Q3-.md'] ?? new Uint8Array())
  expect(note.endsWith(`\n![w:320 cat](../../attachments/${catId}/my%20cat.png)`)).toBe(true)
  expect(archive.missingImages).toBe(0)
  // The trashed note shows the same image: only what is exported is read, once.
  expect(readAttachments).toHaveBeenCalledExactlyOnceWith([catId])
})

test('counts the images without a file and keeps their link', async () => {
  const archive = await buildArchive(illustrated(`![gone](attachment:${goneId})`), {
    format: 'markdown',
    renderHtml: fakeHtml,
    readAttachments: noAttachments,
  })

  expect(archive.missingImages).toBe(1)
  expect(unzipText(archive.data)['Work/Projects/Plan- -Q3-.md']).toContain(`![gone](attachment:${goneId})`)
})

test('reads no attachment for an HTML archive, whose images are embedded', async () => {
  const readAttachments = vi.fn(noAttachments)

  const archive = await buildArchive(illustrated(`![cat](attachment:${catId})`), {
    format: 'html',
    renderHtml: fakeHtml,
    readAttachments,
  })

  expect(readAttachments).not.toHaveBeenCalled()
  expect(archive.missingImages).toBe(0)
})
