import { strToU8, zipSync } from 'fflate'
import { expect, test } from 'vitest'
import { unzipNoteFiles } from './unzip'

function archive(files: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])))
}

test('reads the note files of an archive with their paths', async () => {
  const zip = archive({ 'Work/roadmap.md': '# Plan', 'Home/Pie.html': '<p>Pie</p>' })

  const { entries, skipped } = await unzipNoteFiles(zip)

  const read = await Promise.all(
    entries.map(async (entry) => [entry.path, entry.kind, new TextDecoder().decode(await entry.read())])
  )
  expect(read).toEqual([
    ['Work/roadmap.md', 'markdown', '# Plan'],
    ['Home/Pie.html', 'html', '<p>Pie</p>'],
  ])
  expect(skipped).toEqual([])
})

test('leaves out system files silently, lists images apart, and reports other files', async () => {
  const zip = archive({
    '.DS_Store': 'x',
    '__MACOSX/._a.md': 'x',
    'Pie.assets/image-1.png': 'x',
    'budget.pdf': 'x',
    'inner.zip': 'x',
  })

  const { entries, images, skipped } = await unzipNoteFiles(zip)

  expect(entries).toEqual([])
  expect(images.map((image) => [image.path, image.size, image.tooLarge])).toEqual([
    ['Pie.assets/image-1.png', 1, false],
  ])
  expect(skipped).toEqual([
    { path: 'budget.pdf', reason: 'unsupported' },
    { path: 'inner.zip', reason: 'unsupported' },
  ])
})

test('reads an image of the archive as a typed file, in any order', async () => {
  const zip = archive({ 'a.md': '![](img/one.png)', 'img/one.png': 'ONE', 'img/two.JPG': 'TWO' })
  const { images } = await unzipNoteFiles(zip)

  const [one, two] = images
  const second = await two?.file()
  const first = await one?.file()

  expect([first?.name, first?.type, await first?.text()]).toEqual(['one.png', 'image/png', 'ONE'])
  expect([second?.name, second?.type, await second?.text()]).toEqual(['two.JPG', 'image/jpeg', 'TWO'])
})

test('lists an image past the size limit without inflating it', async () => {
  const zip = archive({ 'a.md': 'x'.repeat(60), 'big.png': 'y'.repeat(60), 'small.png': 'z' })

  const { images, skipped } = await unzipNoteFiles(zip, 100)

  expect(images.map((image) => [image.path, image.tooLarge])).toEqual([
    ['big.png', true],
    ['small.png', false],
  ])
  await expect(images[0]?.file()).rejects.toThrow()
  expect(skipped).toEqual([])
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

test('reads entries in any order, and again after they were read', async () => {
  const zip = archive({ 'a.md': 'A', 'b.md': 'B', 'c.md': 'C' })
  const { entries } = await unzipNoteFiles(zip)
  const text = async (index: number) => new TextDecoder().decode(await entries[index]?.read())

  expect([await text(2), await text(0), await text(2), await text(1)]).toEqual(['C', 'A', 'C', 'B'])
})
