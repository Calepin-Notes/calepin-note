import { expect, test } from 'vitest'
import { LocalApiError, matchLocalApiRoute } from './local_api_routes'

const id = '01890a5d-ac96-774b-bcce-b302099a8057'

function refusal(method: string, path: string): LocalApiError {
  try {
    matchLocalApiRoute(method, path)
  } catch (error) {
    if (error instanceof LocalApiError) return error
  }
  throw new Error('expected a refusal')
}

test.each([
  ['GET', '/v1/notes', 'searchNotes', null],
  ['POST', '/v1/notes', 'createNote', null],
  ['GET', `/v1/notes/${id}`, 'readNote', id],
  ['PATCH', `/v1/notes/${id}`, 'updateNote', id],
  ['DELETE', `/v1/notes/${id}`, 'trashNote', id],
  ['POST', `/v1/notes/${id}/append`, 'appendToNote', id],
  ['PUT', `/v1/notes/${id}/status`, 'setStatus', id],
  ['GET', '/v1/notebooks', 'listNotebooks', null],
  ['POST', '/v1/notebooks', 'createNotebook', null],
  ['PATCH', `/v1/notebooks/${id}`, 'renameNotebook', id],
  ['GET', '/v1/tags', 'listTags', null],
  ['POST', '/v1/tags', 'createTag', null],
  ['GET', '/v1/templates', 'listTemplates', null],
  ['GET', `/v1/notes/${id}/attachments`, 'listAttachments', id],
  ['POST', `/v1/notes/${id}/attachments`, 'addAttachment', id],
  ['GET', `/v1/attachments/${id}`, 'readAttachment', id],
])('routes %s %s to %s', (method, path, operation, routeId) => {
  expect(matchLocalApiRoute(method, path)).toEqual({ operation, id: routeId })
})

test('ignores the case of the method', () => {
  expect(matchLocalApiRoute('get', '/v1/tags').operation).toBe('listTags')
})

test('answers 404 for an unknown path', () => {
  const error = refusal('GET', '/v1/secrets')

  expect(error.status).toBe(404)
  expect(error.code).toBe('not_found')
})

test('answers 405 with the allowed methods for a method the path does not take', () => {
  const error = refusal('DELETE', '/v1/notes')

  expect(error.status).toBe(405)
  expect(error.details).toEqual({ allowed: ['GET', 'POST'] })
})

test('answers 404 for an id that is not percent-encoded properly', () => {
  expect(refusal('GET', '/v1/notes/%E0%A4%A').status).toBe(404)
})

test('answers 405 for an attachment method the API does not offer', () => {
  expect(refusal('DELETE', `/v1/attachments/${id}`)).toMatchObject({
    status: 405,
    details: { allowed: ['GET'] },
  })
})
