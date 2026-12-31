import { expect, test } from 'vitest'
import { base64Length, entityFieldLimits, maxAttachmentBytes } from '@calepin/shared'
import {
  addAttachmentInput,
  appendInput,
  createNoteInput,
  createNotebookInput,
  createTagInput,
  isEntityId,
  parseBody,
  parseQuery,
  renameNotebookInput,
  searchInput,
  statusInput,
  updateNoteInput,
} from './local_api_input'
import { LocalApiError } from './local_api_routes'

const id = '01890a5d-ac96-774b-bcce-b302099a8057'

function refusal(read: () => unknown): LocalApiError {
  try {
    read()
  } catch (error) {
    if (error instanceof LocalApiError) return error
  }
  throw new Error('expected a refusal')
}

test('reads a JSON object body', () => {
  expect(parseBody('{"title":"Hi"}')).toEqual({ title: 'Hi' })
})

test('reads an empty body as an empty object', () => {
  expect(parseBody('  ')).toEqual({})
})

test('answers 400 for a body that is not a JSON object', () => {
  expect(refusal(() => parseBody('not json'))).toMatchObject({ status: 400, code: 'invalid_json' })
  expect(refusal(() => parseBody('[1]'))).toMatchObject({ status: 400, code: 'invalid_json' })
  expect(refusal(() => parseBody('null'))).toMatchObject({ status: 400, code: 'invalid_json' })
})

test('reads the first value of each query parameter', () => {
  expect(parseQuery('query=caf%C3%A9&limit=5&limit=6')).toEqual({ query: 'café', limit: '5' })
})

test('only a UUID names an entity', () => {
  expect(isEntityId(id)).toBe(true)
  expect(isEntityId('42')).toBe(false)
  expect(isEntityId(null)).toBe(false)
})

test('a search without parameters lists the latest 20 notes', () => {
  expect(searchInput({})).toEqual({ limit: 20 })
})

test('reads every search parameter', () => {
  const input = searchInput({ query: 'idea', tag: 'work', notebook: 'Inbox', status: 'active', limit: '5' })

  expect(input).toEqual({ query: 'idea', tag: 'work', notebook: 'Inbox', status: 'active', limit: 5 })
})

test('refuses a search limit out of range', () => {
  expect(refusal(() => searchInput({ limit: '101' })).details).toEqual({
    field: 'limit',
    reason: 'out_of_range',
  })
  expect(refusal(() => searchInput({ limit: 'many' })).details).toEqual({
    field: 'limit',
    reason: 'not_an_integer',
  })
})

test('refuses an unknown status', () => {
  const error = refusal(() => searchInput({ status: 'done' }))

  expect(error).toMatchObject({ status: 422, code: 'invalid_input' })
  expect(error.details).toEqual({ field: 'status', reason: 'unknown_value' })
})

test('reads a new note', () => {
  const input = createNoteInput({ title: 'T', body: 'B', notebook: 'Work', tags: ['a', 'b'], template: id })

  expect(input).toEqual({ title: 'T', body: 'B', notebook: 'Work', tags: ['a', 'b'], template: id })
})

test('refuses a title over its limit', () => {
  const title = 'x'.repeat(entityFieldLimits.title + 1)

  expect(refusal(() => createNoteInput({ title })).details).toEqual({ field: 'title', reason: 'too_long' })
})

test('refuses a NUL character, which the server cannot store', () => {
  expect(refusal(() => createNoteInput({ body: 'a\u0000b' })).details).toEqual({
    field: 'body',
    reason: 'nul_character',
  })
})

test('refuses tags that are not a list of names', () => {
  expect(refusal(() => createNoteInput({ tags: 'work' })).details).toEqual({
    field: 'tags',
    reason: 'not_a_list',
  })
  expect(refusal(() => createNoteInput({ tags: ['  '] })).details).toEqual({ field: 'tags', reason: 'empty' })
  expect(refusal(() => createNoteInput({ tags: [3] })).details).toEqual({
    field: 'tags',
    reason: 'not_a_string',
  })
})

test('refuses a template that is not an id', () => {
  expect(refusal(() => createNoteInput({ template: 'daily' })).details).toEqual({
    field: 'template',
    reason: 'not_an_id',
  })
})

test('an update needs the revision it was read at', () => {
  expect(refusal(() => updateNoteInput({ title: 'T' })).details).toEqual({
    field: 'base_revision',
    reason: 'required',
  })
})

test('an update accepts revision 0, a note not synced yet', () => {
  expect(updateNoteInput({ base_revision: 0, body: 'B' })).toEqual({ baseRevision: 0, body: 'B' })
})

test('appending needs a text', () => {
  expect(appendInput({ text: 'more' })).toEqual({ text: 'more' })
  expect(refusal(() => appendInput({})).details).toEqual({ field: 'text', reason: 'required' })
})

test('a status change needs a known status', () => {
  expect(statusInput({ status: 'completed' })).toEqual({ status: 'completed' })
  expect(refusal(() => statusInput({})).details).toEqual({ field: 'status', reason: 'required' })
})

test('a notebook needs a name that is not blank', () => {
  expect(createNotebookInput({ name: 'Work', parent: 'Inbox' })).toEqual({ name: 'Work', parent: 'Inbox' })
  expect(refusal(() => renameNotebookInput({ name: ' ' })).details).toEqual({
    field: 'name',
    reason: 'empty',
  })
})

test('a tag takes a pastel color', () => {
  expect(createTagInput({ name: 'ideas', color: 'mint' })).toEqual({ name: 'ideas', color: 'mint' })
  expect(refusal(() => createTagInput({ name: 'ideas', color: 'red' })).details).toEqual({
    field: 'color',
    reason: 'unknown_value',
  })
})

test('reads the file name and base64 data of an attachment', () => {
  expect(addAttachmentInput({ filename: 'chart.png', data: 'iVBORw==' }, maxAttachmentBytes)).toEqual({
    filename: 'chart.png',
    data: 'iVBORw==',
  })
})

test('answers 422 for an attachment without a name or data, or with data that is not base64', () => {
  expect(refusal(() => addAttachmentInput({ data: 'QUJD' }, maxAttachmentBytes))).toMatchObject({
    status: 422,
    details: { field: 'filename', reason: 'required' },
  })
  expect(refusal(() => addAttachmentInput({ filename: 'a.png' }, maxAttachmentBytes))).toMatchObject({
    details: { field: 'data', reason: 'required' },
  })
  expect(
    refusal(() => addAttachmentInput({ filename: 'a.png', data: 12 }, maxAttachmentBytes))
  ).toMatchObject({
    details: { field: 'data', reason: 'not_a_string' },
  })
  expect(
    ['', 'data:image/png;base64,QUJD', 'QUJ', 'QU JD'].map(
      (data) => refusal(() => addAttachmentInput({ filename: 'a.png', data }, maxAttachmentBytes)).details
    )
  ).toEqual(Array(4).fill({ field: 'data', reason: 'not_base64' }))
})

test('answers 413 for attachment data over the size limit, before decoding it', () => {
  const data = 'A'.repeat(base64Length(maxAttachmentBytes) + 4)

  expect(refusal(() => addAttachmentInput({ filename: 'big.png', data }, maxAttachmentBytes))).toMatchObject({
    status: 413,
    code: 'attachment_too_large',
    details: { max_bytes: maxAttachmentBytes },
  })
})

test('answers 422 for an attachment name over the length limit', () => {
  expect(
    refusal(() =>
      addAttachmentInput({ filename: `${'a'.repeat(256)}.png`, data: 'QUJD' }, maxAttachmentBytes)
    )
  ).toMatchObject({ details: { field: 'filename', reason: 'too_long' } })
})
