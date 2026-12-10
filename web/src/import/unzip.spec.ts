import { strToU8, zipSync } from 'fflate'
import { expect, test } from 'vitest'
import { unzipNoteFiles } from './unzip'

function archive(files: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])))
}

test('reads the note files of an archive with their paths', async () => {
  const zip = archive({ 'Work/roadmap.md': '# Plan', 'Home/Pie.html': '<p>Pie</p>' })

  const { entries, skipped } = await unzipNoteFiles(zip)

  expect(entries.map((entry) => [entry.path, entry.kind, new TextDecoder().decode(entry.bytes)])).toEqual([
    ['Work/roadmap.md', 'markdown', '# Plan'],
    ['Home/Pie.html', 'html', '<p>Pie</p>'],
  ])
  expect(skipped).toEqual([])
})

test('leaves out system files and images silently, and reports other files', async () => {
  const zip = archive({
    '.DS_Store': 'x',
    '__MACOSX/._a.md': 'x',
    'Pie.assets/image-1.png': 'x',
    'budget.pdf': 'x',
    'inner.zip': 'x',
  })

  const { entries, skipped } = await unzipNoteFiles(zip)

  expect(entries).toEqual([])
  expect(skipped).toEqual([
    { path: 'budget.pdf', reason: 'unsupported' },
    { path: 'inner.zip', reason: 'unsupported' },
  ])
})

test('stops inflating past the size limit', async () => {
  const zip = archive({ 'a.md': 'x'.repeat(60), 'b.md': 'y'.repeat(60) })

  const { entries, skipped } = await unzipNoteFiles(zip, 100)

  expect(entries.map((entry) => entry.path)).toEqual(['a.md'])
  expect(skipped).toEqual([{ path: 'b.md', reason: 'tooLarge' }])
})

test('rejects a file that is not an archive', async () => {
  await expect(unzipNoteFiles(strToU8('not a zip'))).rejects.toThrow()
})
