import { afterEach, expect, test, vi } from 'vitest'
import * as download from '@/helpers/download'
import { appleNotesCommand, appleNotesScriptName, downloadAppleNotesScript } from './apple_notes_script'

afterEach(() => vi.restoreAllMocks())

test('downloads the export script of the repository under its name', async () => {
  const saved = vi.spyOn(download, 'downloadBlob').mockImplementation(() => undefined)

  await downloadAppleNotesScript()

  const [blob, name] = saved.mock.calls[0] ?? []
  expect(name).toBe('export-apple-notes.js')
  expect(await blob?.text()).toContain("Application('Notes')")
})

test('runs the downloaded script towards a folder on the Desktop', () => {
  expect(appleNotesCommand).toBe(
    `osascript -l JavaScript ~/Downloads/${appleNotesScriptName} ~/Desktop/notes-export`
  )
})
