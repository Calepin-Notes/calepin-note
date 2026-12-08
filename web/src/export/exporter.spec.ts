import { expect, test } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import type { ExportFile, ExportLibrary } from '@calepin/shared'
import { buildNote, buildNoteTag, buildNotebook, buildTag } from '@/helpers/entities'
import { buildArchive, buildNoteFile, markdownFile } from './exporter'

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

function unzipText(data: Uint8Array): Record<string, string> {
  return Object.fromEntries(Object.entries(unzipSync(data)).map(([path, bytes]) => [path, strFromU8(bytes)]))
}

test('writes a note as front matter followed by its body', () => {
  const file: ExportFile = {
    path: 'x.md',
    note: library().notes[0] ?? buildNote(ctx('x'), { notebookId: 'x' }),
    notebook: ['Work', 'Projects'],
    tags: ['idea'],
  }
  const text = markdownFile(file)
  expect(text).toContain('title: "Plan: \\"Q3\\""')
  expect(text).toContain('notebook:\n  - "Work"\n  - "Projects"\n')
  expect(text).toContain('tags:\n  - "idea"')
  expect(text.endsWith('---\n\n# Goals\r\n- ship\r\n')).toBe(true)
})

test('builds the full Markdown archive without trashed notes', async () => {
  const files = unzipText(await buildArchive(library(), { format: 'markdown', renderHtml: fakeHtml }))
  expect(Object.keys(files).toSorted()).toEqual(['Work/', 'Work/Projects/', 'Work/Projects/Plan- -Q3-.md'])
  expect(files['Work/Projects/Plan- -Q3-.md']).toContain('id: "plan"')
})

test('builds a notebook archive of HTML files through the renderer', async () => {
  const files = unzipText(
    await buildArchive(library(), { format: 'html', rootNotebookId: 'projects', renderHtml: fakeHtml })
  )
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

  const files = unzipText(
    await buildArchive({ ...base, notes: [reset] }, { format: 'markdown', renderHtml: fakeHtml })
  )

  expect(files['Work/Projects/Plan- -Q3-.md']).toContain('# Goals')
})
