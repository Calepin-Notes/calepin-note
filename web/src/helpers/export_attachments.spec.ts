import { expect, test } from 'vitest'
import { attachmentIds, relativeLink, withArchivedAttachments } from './export_attachments'

const cat = '0190c0de-0000-7000-8000-000000000001'
const dog = '0190c0de-0000-7000-8000-000000000002'
const paths = new Map([[cat, `attachments/${cat}/cat.webp`]])
const archivedCat = `../attachments/${cat}/cat.webp`

test('lists each attachment once, in lower case', () => {
  const body = `![a](attachment:${cat})\n![b](attachment:${dog})\n![c](attachment:${cat.toUpperCase()})`
  expect(attachmentIds(body)).toEqual([cat, dog])
})

test('reads nothing in code, plain text or a malformed id', () => {
  const link = `![a](attachment:${cat})`
  const body = `\`${link}\`\n\n\`\`\`md\n${link}\n\`\`\`\n\nattachment:${cat}\n\n![x](attachment:abc) ![y](attachment:${cat}0)`
  expect(attachmentIds(body)).toEqual([])
})

test.each([
  ['an image with a size', `![w:320 cat](attachment:${cat})`, `![w:320 cat](${archivedCat})`],
  ['an image with a title', `![](attachment:${cat} "Tom")`, `![](${archivedCat} "Tom")`],
  ['an address in angle brackets', `![](<attachment:${cat}>)`, `![](<${archivedCat}>)`],
  ['a link', `[file](attachment:${cat})`, `[file](${archivedCat})`],
  ['a reference definition', `![cat][c]\n\n[c]: attachment:${cat}`, `![cat][c]\n\n[c]: ${archivedCat}`],
])('rewrites %s', (_case, body, expected) => {
  expect(withArchivedAttachments(body, 'Inbox/Note.md', paths)).toBe(expected)
})

test('keeps code, unknown images and line endings as they are', () => {
  const body = `\`![a](attachment:${cat})\`\r\n![dog](attachment:${dog})\r\n`
  expect(withArchivedAttachments(body, 'Inbox/Note.md', paths)).toBe(body)
})

test('links from the depth of the note, with an address Markdown can read', () => {
  expect(relativeLink('note.md', 'attachments/a/x.png')).toBe('attachments/a/x.png')
  expect(relativeLink('A/B/note.md', 'attachments/a/été (1) #2.png')).toBe(
    '../../attachments/a/%C3%A9t%C3%A9%20%281%29%20%232.png'
  )
})
