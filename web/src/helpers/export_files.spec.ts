import { expect, test } from 'vitest'
import {
  baseName,
  dispositionFileName,
  exportExtensions,
  exportMimeTypes,
  notebookArchiveName,
} from './export_files'

const day = new Date(2026, 11, 8, 15, 30)

test('names a notebook archive after the sanitized notebook name', () => {
  expect(notebookArchiveName('Work: Q3/Q4', day)).toBe('Work- Q3-Q4-2026-12-08.zip')
  expect(notebookArchiveName('', day)).toBe('untitled-2026-12-08.zip')
})

test('keeps the last segment of an archive path', () => {
  expect(baseName('Work/Projects/Plan.md')).toBe('Plan.md')
  expect(baseName('Plan.md')).toBe('Plan.md')
})

test('maps each format to its extension and type', () => {
  expect(exportExtensions).toEqual({ markdown: '.md', html: '.html' })
  expect(exportMimeTypes.zip).toBe('application/zip')
  expect(exportMimeTypes.html).toContain('text/html')
})

test('reads the file name of a Content-Disposition header', () => {
  expect(dispositionFileName('attachment; filename="calepin-notes-account-2026-12-12.zip"')).toBe(
    'calepin-notes-account-2026-12-12.zip'
  )
  expect(dispositionFileName('attachment; filename=archive.zip')).toBe('archive.zip')
})

test('keeps only the last segment of a file name with folders', () => {
  expect(dispositionFileName('attachment; filename="../etc/passwd"')).toBe('passwd')
  expect(dispositionFileName('attachment; filename="a\\b.zip"')).toBe('b.zip')
})

test('answers null without a usable file name', () => {
  expect(dispositionFileName(null)).toBeNull()
  expect(dispositionFileName('attachment')).toBeNull()
  expect(dispositionFileName('attachment; filename=""')).toBeNull()
})
