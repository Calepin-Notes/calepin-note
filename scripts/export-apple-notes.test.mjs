import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createContext, runInContext } from 'node:vm'

// The script is JavaScript for Automation, run by `osascript` on a Mac: it
// has no exports. Its pure functions are loaded here in a sandbox, without
// Notes; `run` (Notes and file system) is never called.
const source = readFileSync(new URL('./export-apple-notes.js', import.meta.url), 'utf8')
const script = createContext({})
runInContext(source, script)

const plain = (value) => JSON.parse(JSON.stringify(value))

test('makes names valid on every system', () => {
  assert.equal(script.safeName('Recettes / été: "tarte"?'), 'Recettes - été- -tarte--')
  assert.equal(script.safeName('  .hidden. '), 'hidden')
  assert.equal(script.safeName('line\nbreak\ttab'), 'line break tab')
  assert.equal(script.safeName(''), 'untitled')
  assert.equal(script.safeName('x'.repeat(300)).length, 100)
})

test('numbers notes of the same name, whatever the case', () => {
  const taken = new Set()

  const names = ['Pie', 'pie', 'PIE', 'Cake'].map((name) => script.uniqueName(name, taken))

  assert.deepEqual(names, ['Pie', 'pie (2)', 'PIE (3)', 'Cake'])
})

test('writes dates as ISO 8601 and leaves out invalid ones', () => {
  assert.equal(script.isoDate(new Date(Date.UTC(2023, 8, 14, 8, 15))), '2023-09-14T08:15:00.000Z')
  assert.equal(script.isoDate(new Date('nope')), '')
  assert.equal(script.isoDate(undefined), '')
})

test('saves embedded images as files and points the note at them', () => {
  const body = '<div><img style="max-width: 100%;" src="data:image/png;base64,AAAA"/></div><img src=\'data:image/jpeg;base64,BBBB\'>'

  const extracted = plain(script.extractDataImages(body, 'Pie.assets'))

  assert.equal(
    extracted.body,
    '<div><img style="max-width: 100%;" src="Pie.assets/image-1.png"/></div><img src=\'Pie.assets/image-2.jpg\'>'
  )
  assert.deepEqual(extracted.images, [
    { file: 'image-1.png', base64: 'AAAA' },
    { file: 'image-2.jpg', base64: 'BBBB' },
  ])
})

test('leaves images on the web and notes without image untouched', () => {
  const body = '<div>Text <img src="https://example.test/a.png"></div>'

  assert.deepEqual(plain(script.extractDataImages(body, 'x.assets')), { body, images: [] })
})

test('writes the document the importer reads', () => {
  const body = [
    '<div><h1>Tarte aux pommes &amp; poires</h1></div>',
    '<div><br></div>',
    '<div>Ingrédients :</div>',
    '<ul>',
    '<li>3 pommes</li>',
    '</ul>',
    '<div><img style="max-width: 100%; max-height: 100%;" src="data:image/png;base64,AAAA"/><br></div>',
    '<div><img src="data:image/jpeg;base64,BBBB"/></div>',
  ].join('\n')
  const title = 'Tarte aux pommes & poires'
  const extracted = script.extractDataImages(body, `${title}.assets`)

  const document = script.noteDocument({
    title,
    created: new Date('2023-09-14T08:15:00.000Z'),
    modified: new Date('2024-02-03T17:40:00.000Z'),
    body: extracted.body,
  })

  assert.equal(document, readFileSync(new URL('./fixtures/apple-note.html', import.meta.url), 'utf8'))
})

test('builds nested folder paths from a flat list', () => {
  const paths = script.folderPaths([
    { id: 'f2', name: 'Projects', parentId: 'f1' },
    { id: 'f1', name: 'Work', parentId: 'account' },
    { id: 'f3', name: 'Home', parentId: null },
  ])

  assert.deepEqual(plain([...paths]), [
    ['f2', ['Work', 'Projects']],
    ['f1', ['Work']],
    ['f3', ['Home']],
  ])
})

test('stops on a folder cycle instead of recursing forever', () => {
  const paths = script.folderPaths([
    { id: 'a', name: 'A', parentId: 'b' },
    { id: 'b', name: 'B', parentId: 'a' },
  ])

  assert.deepEqual(plain(paths.get('a')), ['B', 'A'])
})

test('reads the output directory and folders to skip', () => {
  assert.deepEqual(plain(script.parseArgs(['~/out', '--skip', 'Archive', '--skip', 'Old'])), {
    output: '~/out',
    skip: ['Archive', 'Old'],
  })
  assert.deepEqual(plain(script.parseArgs([])), { output: '', skip: [] })
})

test('skips the trash and the folders asked for, with what they hold', () => {
  assert.equal(script.isSkippedFolder(['Suppressions récentes'], []), true)
  assert.equal(script.isSkippedFolder(['recently deleted'], []), true)
  assert.equal(script.isSkippedFolder(['Work', 'Archive', '2020'], ['archive']), true)
  assert.equal(script.isSkippedFolder(['Work'], ['Archive']), false)
})

test('sums up what was exported and what was left out', () => {
  const text = script.summary({ output: '/out', notes: 12, images: 3, attachments: 1, locked: ['Secret'], failed: [] })

  assert.equal(
    text,
    [
      '12 note(s) exported to /out',
      '3 image(s) saved next to their note',
      '1 other attachment(s) not exported (PDF, scans, drawings…)',
      'Locked notes skipped (unlock them in Notes to export them): Secret',
    ].join('\n')
  )
})
