import { describe, expect, test } from 'vitest'
import { ApiError } from '@/api/errors'
import {
  classifyUploadError,
  describeFailedUploads,
  stopsUploadPass,
  waitingNoteDelay,
} from './attachment_upload'

describe('classifyUploadError', () => {
  test.each([
    [new ApiError(0, 'E_NETWORK'), 'retry'],
    [new ApiError(500, 'E_UNKNOWN'), 'retry'],
    [new ApiError(503, 'E_UNKNOWN'), 'retry'],
    [new ApiError(429, 'E_TOO_MANY_REQUESTS'), 'retry'],
    [new ApiError(404, 'E_ATTACHMENT_NOT_FOUND'), 'retry'],
    [new ApiError(401, 'E_UNKNOWN'), 'halt'],
    [new ApiError(409, 'E_SESSION_USER_MISMATCH'), 'halt'],
    [new ApiError(413, 'E_ATTACHMENT_TOO_LARGE'), 'failed'],
    [new ApiError(413, 'E_ATTACHMENT_QUOTA_EXCEEDED'), 'failed'],
    [new ApiError(415, 'E_ATTACHMENT_UNSUPPORTED_TYPE'), 'failed'],
    [new ApiError(409, 'E_ATTACHMENT_CONFLICT'), 'failed'],
    [new ApiError(422, 'E_ATTACHMENT_CHECKSUM_MISMATCH'), 'failed'],
  ])('classifies %o as %s', (error, expected) => {
    expect(classifyUploadError(error)).toBe(expected)
  })

  test('retries an error that is not an API error (a local failure)', () => {
    expect(classifyUploadError(new Error('IndexedDB'))).toBe('retry')
  })
})

describe('stopsUploadPass', () => {
  test.each([
    [new ApiError(0, 'E_NETWORK'), true],
    [new Error('IndexedDB'), true],
    [new ApiError(401, 'E_UNKNOWN'), true],
    [new ApiError(429, 'E_TOO_MANY_REQUESTS'), true],
    [new ApiError(503, 'E_UNKNOWN'), false],
    [new ApiError(404, 'E_NOTE_NOT_FOUND'), false],
    [new ApiError(413, 'E_ATTACHMENT_TOO_LARGE'), false],
  ])('says whether %o concerns the whole queue: %s', (error, expected) => {
    expect(stopsUploadPass(error)).toBe(expected)
  })
})

describe('describeFailedUploads', () => {
  const file = { id: 'a1', filename: 'cat.webp', deleted_at: null }
  const deletedAt = '2026-12-24T00:00:00.000Z'
  const body = '![cat](attachment:a1)'

  test('gives each refused image with the title of its note', () => {
    expect(describeFailedUploads([file], [{ title: 'Trip', body, deleted_at: null }])).toEqual([
      { id: 'a1', filename: 'cat.webp', noteTitle: 'Trip' },
    ])
  })

  test('leaves out deleted images, and those whose note is deleted or gone', () => {
    const rows = [{ ...file, deleted_at: deletedAt }, file, file]
    const notes = [
      { title: 'Trip', body, deleted_at: null },
      { title: 'Old', body, deleted_at: deletedAt },
      undefined,
    ]

    expect(describeFailedUploads(rows, notes, [body])).toEqual([])
  })

  test('leaves out an image no text shows any more', () => {
    const note = { title: 'Trip', body: 'No image', deleted_at: null }

    expect(describeFailedUploads([file], [note], ['![dog](attachment:a2)'])).toEqual([])
  })

  test('keeps an image moved to another text', () => {
    const note = { title: 'Trip', body: '', deleted_at: null }

    expect(describeFailedUploads([file], [note], [body])).toHaveLength(1)
  })
})

test('looks again soon for a note still to be sent, never later than the sync itself runs', () => {
  expect(waitingNoteDelay(1)).toBe(2_000)
  expect(waitingNoteDelay(50)).toBe(30_000)
})
