import { expect, test, vi } from 'vitest'
import { noteIdParam, noteWindowTitle, openNoteWindow, OPEN_NOTE_WINDOW_COMMAND } from './note_window'

test('asks the native side to open the note in its own window', async () => {
  const invoke = vi.fn().mockResolvedValue(undefined)

  await openNoteWindow(invoke, 'note-1')

  expect(invoke).toHaveBeenCalledWith(OPEN_NOTE_WINDOW_COMMAND, { noteId: 'note-1' })
})

test('asks for a new note when no note is given', async () => {
  const invoke = vi.fn().mockResolvedValue(undefined)

  await openNoteWindow(invoke, null)

  expect(invoke).toHaveBeenCalledWith(OPEN_NOTE_WINDOW_COMMAND, { noteId: null })
})

test('passes on a refusal of the native side', async () => {
  const invoke = vi.fn().mockRejectedValue(new Error('not a note id'))

  await expect(openNoteWindow(invoke, 'a/b')).rejects.toThrow('not a note id')
})

test('reads the note id of the route', () => {
  expect(noteIdParam('note-1')).toBe('note-1')
  expect(noteIdParam(['note-2'])).toBe('note-2')
})

test('reads a new note from a route without id', () => {
  expect(noteIdParam(undefined)).toBeNull()
  expect(noteIdParam('')).toBeNull()
  expect(noteIdParam([])).toBeNull()
})

test('titles the window after the note', () => {
  expect(noteWindowTitle('  Groceries ', 'Untitled')).toBe('Groceries')
})

test('titles the window of an untitled note with the untitled label', () => {
  expect(noteWindowTitle('   ', 'Untitled')).toBe('Untitled')
  expect(noteWindowTitle(undefined, 'Untitled')).toBe('Untitled')
})
