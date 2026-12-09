import { expect, test } from 'vitest'
import {
  fallbackNotebookId,
  newNoteNotebookId,
  notebookInScope,
  type PlacementContext,
} from './note_placement'

const outside: PlacementContext = { defaultNotebookId: 'inbox', workspaceId: null, workspaceScope: null }
const workspace: PlacementContext = {
  defaultNotebookId: 'inbox',
  workspaceId: 'work',
  workspaceScope: new Set(['work', 'sub']),
}

test('falls back to the default notebook outside a workspace', () => {
  expect(fallbackNotebookId(outside)).toBe('inbox')
})

test('falls back to the workspace root when the default notebook is outside it', () => {
  expect(fallbackNotebookId(workspace)).toBe('work')
})

test('keeps the default notebook when it is inside the workspace', () => {
  expect(fallbackNotebookId({ ...workspace, defaultNotebookId: 'sub' })).toBe('sub')
})

test('has no fallback without any notebook', () => {
  expect(fallbackNotebookId({ ...outside, defaultNotebookId: null })).toBeNull()
})

test('creates a note in the viewed notebook', () => {
  expect(newNoteNotebookId({ kind: 'notebook', id: 'sub' }, workspace)).toBe('sub')
})

test('creates a note from other views in the fallback notebook', () => {
  expect(newNoteNotebookId({ kind: 'all' }, workspace)).toBe('work')
  expect(newNoteNotebookId({ kind: 'status', status: 'active' }, outside)).toBe('inbox')
})

test('creates nothing from the trash', () => {
  expect(newNoteNotebookId({ kind: 'trash' }, outside)).toBeNull()
})

test('creates nothing from the conflicts', () => {
  expect(newNoteNotebookId({ kind: 'conflicts' }, outside)).toBeNull()
})

test('keeps a named notebook inside the workspace or outside any workspace', () => {
  expect(notebookInScope('sub', new Set(['work', 'sub']))).toBe('sub')
  expect(notebookInScope('other', null)).toBe('other')
})

test('drops a named notebook outside the workspace, or a missing one', () => {
  expect(notebookInScope('other', new Set(['work']))).toBeNull()
  expect(notebookInScope(undefined, null)).toBeNull()
})
