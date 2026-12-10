import { expect, test } from 'vitest'
import {
  defaultEditorPreferences,
  parseEditorPreferences,
  togglePreview,
  toggleSplit,
} from './editor_preferences'

test('falls back to the defaults for missing or broken values', () => {
  expect(parseEditorPreferences(null)).toEqual(defaultEditorPreferences)
  expect(parseEditorPreferences('{oops')).toEqual(defaultEditorPreferences)
  expect(parseEditorPreferences('"text"')).toEqual(defaultEditorPreferences)
  expect(
    parseEditorPreferences(
      '{"mode":"wysiwyg","wrap":1,"lineNumbers":"yes","fetchUrlTitles":"no","githubSnippets":0}'
    )
  ).toEqual(defaultEditorPreferences)
})

test('keeps valid stored values', () => {
  const stored = {
    mode: 'split',
    wrap: 'prose',
    lineNumbers: true,
    readingWidth: 'full',
    fetchUrlTitles: false,
    githubSnippets: false,
  }
  expect(parseEditorPreferences(JSON.stringify(stored))).toEqual(stored)
})

test('toggles the preview and side-by-side modes', () => {
  expect(togglePreview('editor')).toBe('preview')
  expect(togglePreview('split')).toBe('preview')
  expect(togglePreview('preview')).toBe('editor')
  expect(toggleSplit('editor')).toBe('split')
  expect(toggleSplit('preview')).toBe('split')
  expect(toggleSplit('split')).toBe('editor')
})

test('looks up the titles of pasted addresses unless it was turned off', () => {
  expect(defaultEditorPreferences.fetchUrlTitles).toBe(true)
  expect(parseEditorPreferences('{"lineNumbers":true}').fetchUrlTitles).toBe(true)
  expect(parseEditorPreferences('{"fetchUrlTitles":false}').fetchUrlTitles).toBe(false)
})

test('shows GitHub snippets unless it was turned off', () => {
  expect(defaultEditorPreferences.githubSnippets).toBe(true)
  expect(parseEditorPreferences('{"fetchUrlTitles":false}').githubSnippets).toBe(true)
  expect(parseEditorPreferences('{"githubSnippets":false}').githubSnippets).toBe(false)
  expect(parseEditorPreferences('{"githubSnippets":"false"}').githubSnippets).toBe(true)
})
