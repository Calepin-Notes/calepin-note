import { afterEach, expect, test } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { closeTestDatabase, freshTestDatabase, TEST_USER_ID } from './test_database'
import { buildNote, buildNoteTag, buildNotebook, buildTag } from '@/helpers/entities'
import { buildArchive } from '@/export/exporter'
import { readExportLibrary, readNoteExport } from './export_snapshot'

afterEach(closeTestDatabase)

const ctx = (id: string) => ({ userId: TEST_USER_ID, id, now: '2026-12-01T10:00:00.000Z' })

async function seed() {
  const db = await freshTestDatabase()
  await db.notebooks.bulkPut([buildNotebook(ctx('inbox'), { name: 'Inbox', parentId: null, position: 1 })])
  await db.notes.bulkPut([
    buildNote(ctx('n1'), { notebookId: 'inbox', title: 'One' }),
    buildNote(ctx('n2'), { notebookId: 'inbox', title: 'Two' }),
  ])
  await db.tags.bulkPut([buildTag(ctx('t1'), 'idea', 'mint'), buildTag(ctx('t2'), 'other', 'rose')])
  await db.note_tags.bulkPut([buildNoteTag(ctx('l1'), 'n1', 't1'), buildNoteTag(ctx('l2'), 'n2', 't2')])
  return db
}

test('reads every table of the library', async () => {
  const db = await seed()
  const library = await readExportLibrary(db)
  expect([
    library.notebooks.length,
    library.notes.length,
    library.tags.length,
    library.noteTags.length,
  ]).toEqual([1, 2, 2, 2])
})

test('reads one note with only its own tags', async () => {
  const db = await seed()
  const library = await readNoteExport(db, 'n1')
  expect(library.notes.map((note) => note.id)).toEqual(['n1'])
  expect(library.tags.map((tag) => tag.name)).toEqual(['idea'])
  expect(library.noteTags.map((link) => link.id)).toEqual(['l1'])
})

test('reads nothing for an unknown note', async () => {
  const db = await seed()
  const library = await readNoteExport(db, 'nope')
  expect(library.notes).toEqual([])
  expect(library.tags).toEqual([])
})

test('exports 5 000 notes from the local database in reasonable time', async () => {
  const db = await freshTestDatabase()
  const notebooks = Array.from({ length: 50 }, (_, index) =>
    buildNotebook(ctx(`nb-${index}`), {
      name: `Notebook ${index % 10}`,
      parentId: index < 10 ? null : `nb-${index % 10}`,
      position: index,
    })
  )
  const notes = Array.from({ length: 5_000 }, (_, index) =>
    buildNote(ctx(`note-${index}`), {
      notebookId: `nb-${index % 50}`,
      title: `Note ${index % 700}`,
      body: `# Note ${index}\n\n${'Some text in the body. '.repeat(40)}\n`,
    })
  )
  const tags = [buildTag(ctx('tag'), 'bulk', 'mint')]
  const links = notes.map((note, index) => buildNoteTag(ctx(`link-${index}`), note.id, 'tag'))
  await db.notebooks.bulkPut(notebooks)
  await db.notes.bulkPut(notes)
  await db.tags.bulkPut(tags)
  await db.note_tags.bulkPut(links)

  const started = performance.now()
  const { data } = await buildArchive(await readExportLibrary(db), {
    format: 'markdown',
    renderHtml: () => Promise.reject(new Error('not used')),
    readAttachments: async () => new Map(),
  })
  const elapsed = performance.now() - started

  const files = Object.entries(unzipSync(data)).filter(([path]) => path.endsWith('.md'))
  expect(files).toHaveLength(5_000)
  expect(strFromU8(files[0]?.[1] ?? new Uint8Array())).toContain('tags:\n  - "bulk"')
  expect(elapsed).toBeLessThan(10_000)
}, 30_000)
