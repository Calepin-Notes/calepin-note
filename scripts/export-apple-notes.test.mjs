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
const plainEntries = (map) => plain(Array.from(map.entries()))

test('makes names valid on every system', () => {
  assert.equal(script.safeName('Recettes / été: "tarte"?'), 'Recettes - été- -tarte--')
  assert.equal(script.safeName('  .hidden. '), 'hidden')
  assert.equal(script.safeName('line\nbreak\ttab'), 'line break tab')
  assert.equal(script.safeName(''), 'untitled')
  assert.equal(script.safeName('x'.repeat(300)).length, 200)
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

const utf8Bytes = (text) => new TextEncoder().encode(text).length

test('cuts long names by bytes, never inside a character', () => {
  const cjk = script.safeName('漢'.repeat(150))
  const emoji = script.safeName('x'.repeat(198) + '🎉 party')

  assert.equal(cjk, '漢'.repeat(66))
  assert.ok(utf8Bytes(cjk) <= 200)
  assert.equal(emoji, 'x'.repeat(198))
  assert.equal(script.truncateBytes('héllo', 3), 'hé')
})

test('numbers past a name that already carries a number', () => {
  const taken = new Set(['pie', 'pie (2)'])

  assert.equal(script.uniqueName('Pie', taken), 'Pie (3)')
})

test('escapes what would break out of the title or an attribute', () => {
  assert.equal(script.escapeHtml(`<b> "L'été" & co`), '&lt;b&gt; &quot;L&#39;été&quot; &amp; co')
  const html = script.noteDocument({ title: '</title><script>x</script>', body: '' })

  assert.ok(html.includes('<title>&lt;/title&gt;&lt;script&gt;x&lt;/script&gt;</title>'))
})

test('gives folders that would share a directory one each', () => {
  const folders = [
    { id: 'a', name: 'A/B', parentId: null },
    { id: 'b', name: 'A:B', parentId: null },
    { id: 'c', name: 'a-b', parentId: null },
    { id: 'd', name: 'Notes', parentId: 'a' },
    { id: 'e', name: 'Notes', parentId: 'b' },
  ]

  assert.deepEqual(Object.fromEntries(plainEntries(script.outputDirectories(folders))), {
    a: ['A-B'],
    b: ['A-B (2)'],
    c: ['a-b (3)'],
    d: ['A-B', 'Notes'],
    e: ['A-B (2)', 'Notes'],
  })
})

test('stops on a folder cycle when naming directories', () => {
  const folders = [
    { id: 'a', name: 'A', parentId: 'b' },
    { id: 'b', name: 'B', parentId: 'a' },
  ]

  assert.deepEqual(Object.fromEntries(plainEntries(script.outputDirectories(folders))), { a: ['B', 'A'], b: ['A', 'B'] })
})

test('skips the trash in more system languages', () => {
  assert.equal(script.isSkippedFolder(['最近削除した項目'], []), true)
  assert.equal(script.isSkippedFolder(['Senast raderade', 'Old'], []), true)
})

test('reports images that could not be saved, and folders among the failures', () => {
  const text = script.summary({ output: '/out', notes: 1, images: 0, failedImages: 2, attachments: 0, locked: [], failed: ['/out/Work'] })

  assert.ok(text.includes('2 image(s) could not be saved'))
  assert.ok(text.includes('Notes or folders that could not be exported: /out/Work'))
})
