import { test } from '@japa/runner'
import { Readable } from 'node:stream'
import { mediaType, readLimited } from '#helpers/request_body'

test.group('readLimited', () => {
  test('returns the whole body within the limit', async ({ assert }) => {
    const stream = Readable.from([Buffer.from('ab'), Buffer.from('cd')])

    const body = await readLimited(stream, 4)

    assert.equal(body?.toString(), 'abcd')
  })

  test('returns null once the body exceeds the limit', async ({ assert }) => {
    const stream = Readable.from([Buffer.from('abc'), Buffer.from('def')])

    assert.isNull(await readLimited(stream, 4))
  })

  test('returns an empty buffer for an empty body', async ({ assert }) => {
    const body = await readLimited(Readable.from([]), 4)

    assert.equal(body?.length, 0)
  })
})

test.group('mediaType', () => {
  test('drops parameters and lower-cases', ({ assert }) => {
    assert.equal(mediaType('Image/PNG; charset=binary'), 'image/png')
  })

  test('is null without a header', ({ assert }) => {
    assert.isNull(mediaType(undefined))
    assert.isNull(mediaType(' '))
  })
})
