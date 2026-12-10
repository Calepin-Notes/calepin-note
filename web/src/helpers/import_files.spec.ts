import { expect, test } from 'vitest'
import {
  classifyImportFile,
  fileStem,
  folderNames,
  importKind,
  isIgnoredPath,
  maxImportFileBytes,
  pathSegments,
  supportsFolderPicker,
} from './import_files'

test('splits a path on both separators', () => {
  expect(pathSegments('Work\\Projects//roadmap.md')).toEqual(['Work', 'Projects', 'roadmap.md'])
})

test.each([
  ['note.md', 'markdown'],
  ['note.MARKDOWN', 'markdown'],
  ['Recipes/Pie.html', 'html'],
  ['page.htm', 'html'],
  ['export.zip', 'zip'],
  ['photo.PNG', 'image'],
])('reads the kind of %s', (path, kind) => {
  expect(importKind(path)).toBe(kind)
})

test.each(['notes.pdf', 'README', '.md', 'archive.tar.gz'])('cannot read %s', (path) => {
  expect(importKind(path)).toBeNull()
})

test.each(['.DS_Store', 'Work/.DS_Store', '.git/config.md', '__MACOSX/Work/._note.md', 'Thumbs.db'])(
  'ignores the system file %s',
  (path) => {
    expect(isIgnoredPath(path)).toBe(true)
  }
)

test('ignores image files, counted where notes show them', () => {
  expect(isIgnoredPath('Pie.assets/image-1.png')).toBe(true)
})

test('keeps note files and unknown files', () => {
  expect(isIgnoredPath('Work/roadmap.md')).toBe(false)
  expect(isIgnoredPath('Work/budget.pdf')).toBe(false)
})

test('lists the folders above a file', () => {
  expect(folderNames('Work/Projects/roadmap.md')).toEqual(['Work', 'Projects'])
  expect(folderNames('roadmap.md')).toEqual([])
})

test('drops the picked folder', () => {
  expect(folderNames('export/Work/roadmap.md', { stripRoot: true })).toEqual(['Work'])
  expect(folderNames('export/roadmap.md', { stripRoot: true })).toEqual([])
})

test('takes the file name without its extension', () => {
  expect(fileStem('Work/road.map.md')).toBe('road.map')
  expect(fileStem('README')).toBe('README')
})

test('classifies files by what the import does with them', () => {
  expect(classifyImportFile('Work/a.md', 10)).toBe('markdown')
  expect(classifyImportFile('all.zip', 10)).toBe('zip')
  expect(classifyImportFile('.DS_Store', 10)).toBe('ignored')
  expect(classifyImportFile('budget.pdf', 10)).toBe('unsupported')
  expect(classifyImportFile('huge.html', maxImportFileBytes + 1)).toBe('tooLarge')
})

test('detects the folder picker', () => {
  expect(supportsFolderPicker({ webkitdirectory: false })).toBe(true)
  expect(supportsFolderPicker({})).toBe(false)
})
