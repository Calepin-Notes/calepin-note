import { expect, test, vi } from 'vitest'
import { answerLocalApiRequest, errorAnswer, type LocalApiOperations } from './local_api_dispatch'
import { LocalApiError, type LocalApiRequest } from './local_api_routes'

const id = '01890a5d-ac96-774b-bcce-b302099a8057'

function fakeOperations(): LocalApiOperations {
  return {
    searchNotes: vi.fn(async () => ({ notes: [] })),
    readNote: vi.fn(async () => ({ id })),
    createNote: vi.fn(async () => ({ id })),
    updateNote: vi.fn(async () => ({ id })),
    appendToNote: vi.fn(async () => ({ id })),
    setStatus: vi.fn(async () => ({ id })),
    trashNote: vi.fn(async () => ({ id, trashed: true })),
    listNotebooks: vi.fn(() => ({ notebooks: [] })),
    createNotebook: vi.fn(async () => ({ id })),
    renameNotebook: vi.fn(async () => ({ id })),
    listTags: vi.fn(() => ({ tags: [] })),
    createTag: vi.fn(async () => ({ id })),
    listTemplates: vi.fn(() => ({ templates: [] })),
  }
}

function request(method: string, path: string, fields: Partial<LocalApiRequest> = {}): LocalApiRequest {
  return { id: 1, method, path, query: '', body: '', ...fields }
}

test('passes the checked search parameters on', async () => {
  const operations = fakeOperations()

  const answer = await answerLocalApiRequest(
    request('GET', '/v1/notes', { query: 'query=idea&limit=3' }),
    operations
  )

  expect(answer).toEqual({ status: 200, body: '{"notes":[]}' })
  expect(operations.searchNotes).toHaveBeenCalledWith({ query: 'idea', limit: 3 })
})

test('answers 201 for a creation', async () => {
  const operations = fakeOperations()

  const answer = await answerLocalApiRequest(
    request('POST', '/v1/notes', { body: '{"title":"Hi"}' }),
    operations
  )

  expect(answer.status).toBe(201)
  expect(operations.createNote).toHaveBeenCalledWith({ title: 'Hi' })
})

test('passes the id and the body of an update', async () => {
  const operations = fakeOperations()

  await answerLocalApiRequest(
    request('PATCH', `/v1/notes/${id}`, { body: '{"base_revision":2,"body":"B"}' }),
    operations
  )

  expect(operations.updateNote).toHaveBeenCalledWith(id, { baseRevision: 2, body: 'B' })
})

test('passes the text to append and the status to set', async () => {
  const operations = fakeOperations()

  await answerLocalApiRequest(
    request('POST', `/v1/notes/${id}/append`, { body: '{"text":"more"}' }),
    operations
  )
  await answerLocalApiRequest(
    request('PUT', `/v1/notes/${id}/status`, { body: '{"status":"active"}' }),
    operations
  )

  expect(operations.appendToNote).toHaveBeenCalledWith(id, 'more')
  expect(operations.setStatus).toHaveBeenCalledWith(id, 'active')
})

test('an id that is not a UUID names nothing', async () => {
  const operations = fakeOperations()

  const answer = await answerLocalApiRequest(request('GET', '/v1/notes/42'), operations)

  expect(answer).toEqual({ status: 404, body: '{"error":{"code":"not_found"}}' })
  expect(operations.readNote).not.toHaveBeenCalled()
})

test('refused input writes nothing', async () => {
  const operations = fakeOperations()

  const answer = await answerLocalApiRequest(request('POST', '/v1/tags', { body: '{}' }), operations)

  expect(answer).toEqual({
    status: 422,
    body: '{"error":{"code":"invalid_input","field":"name","reason":"required"}}',
  })
  expect(operations.createTag).not.toHaveBeenCalled()
})

test('a refusal of an operation keeps its status and details', async () => {
  const operations = fakeOperations()
  vi.mocked(operations.trashNote).mockRejectedValue(new LocalApiError(404, 'not_found'))

  const answer = await answerLocalApiRequest(request('DELETE', `/v1/notes/${id}`), operations)

  expect(answer.status).toBe(404)
})

test('an unexpected failure answers 500 without its message', () => {
  expect(errorAnswer(new Error('IndexedDB is gone'))).toEqual({
    status: 500,
    body: '{"error":{"code":"internal_error"}}',
  })
})
