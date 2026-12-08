import { expect, test } from 'vitest'
import { decodeFragment, escapeLinkText, noteLinkHref, noteLinkMarkdown, parseNoteLink } from './note_links'

test('builds hrefs for a note, a line, a range and a heading', () => {
  expect(noteLinkHref({ noteId: 'n1', target: { kind: 'note' } })).toBe('calepin://note/n1')
  expect(noteLinkHref({ noteId: 'n1', target: { kind: 'lines', from: 3, to: 3 } })).toBe('calepin://note/n1#L3')
  expect(noteLinkHref({ noteId: 'n1', target: { kind: 'lines', from: 3, to: 9 } })).toBe(
    'calepin://note/n1#L3-L9'
  )
  expect(noteLinkHref({ noteId: 'n1', target: { kind: 'heading', slug: 'intro' } })).toBe(
    'calepin://note/n1#intro'
  )
})

test('parses every kind of note link back', () => {
  expect(parseNoteLink('calepin://note/n1')).toEqual({ noteId: 'n1', target: { kind: 'note' } })
  expect(parseNoteLink('calepin://note/n1#L9-L3')).toEqual({
    noteId: 'n1',
    target: { kind: 'lines', from: 3, to: 9 },
  })
  expect(parseNoteLink('calepin://note/n1#L4')).toEqual({ noteId: 'n1', target: { kind: 'lines', from: 4, to: 4 } })
  expect(parseNoteLink('calepin://note/n1#caf%C3%A9')).toEqual({
    noteId: 'n1',
    target: { kind: 'heading', slug: 'café' },
  })
})

test('rejects other URLs and malformed ids', () => {
  expect(parseNoteLink('https://example.test')).toBeNull()
  expect(parseNoteLink('calepin://note/')).toBeNull()
  expect(parseNoteLink('calepin://note/a b')).toBeNull()
})

test('escapes brackets in the link text', () => {
  expect(escapeLinkText('a [b] \\c')).toBe('a \\[b\\] \\\\c')
  expect(noteLinkMarkdown('My [note]', { noteId: 'x', target: { kind: 'note' } })).toBe(
    '[My \\[note\\]](calepin://note/x)'
  )
})

test('keeps a malformed heading escape as written instead of throwing', () => {
  expect(parseNoteLink('calepin://note/abc#%E0')).toEqual({ noteId: 'abc', target: { kind: 'heading', slug: '%E0' } })
})

test('decodes URL fragments, keeping malformed ones as written', () => {
  expect(decodeFragment('%C3%A9t%C3%A9')).toBe('été')
  expect(decodeFragment('%E0')).toBe('%E0')
})
