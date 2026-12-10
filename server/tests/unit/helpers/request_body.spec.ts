import { test } from '@japa/runner'
import { Readable } from 'node:stream'
import { mediaType, parseContentLength, readLimited } from '#helpers/request_body'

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

  test('resolves at once on excess, without reading the rest of the stream', async ({ assert }) => {
    let pulled = 0
    const stream = new Readable({
      read() {
        pulled += 1
        this.push(Buffer.alloc(10))
      },
    })

    const body = await readLimited(stream, 25)

    assert.isNull(body)
    assert.isTrue(stream.isPaused())
    const afterResolve = pulled
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(pulled, afterResolve)
    stream.destroy()
  })

  test('rejects when the stream is destroyed before its end', async ({ assert }) => {
    const stream = new Readable({ read() {} })
    stream.push(Buffer.from('ab'))

    const pending = readLimited(stream, 10)
    setImmediate(() => stream.destroy())

    await assert.rejects(() => pending, 'Request aborted')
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

test.group('parseContentLength', () => {
  test('parses a plain integer and treats a missing header as null', ({ assert }) => {
    assert.equal(parseContentLength('120'), 120)
    assert.isNull(parseContentLength(undefined))
    assert.isNull(parseContentLength(''))
  })

  test('returns NaN for garbage, negative and fractional values', ({ assert }) => {
    ;['abc', '-5', '1.5', '1e3', '0x10'].forEach((value) => {
      assert.isNaN(parseContentLength(value)!)
    })
  })
})
