import { test } from '@japa/runner'
import { Readable } from 'node:stream'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import {
  decodedBytes,
  limitBytes,
  readableEncoding,
  type ReadableEncoding,
} from '#helpers/content_encoding'

const text = '<title>Compressed page</title>'
const cap = 64 * 1024
const compress = {
  identity: (body: Buffer) => body,
  gzip: (body: Buffer) => gzipSync(body),
  br: (body: Buffer) =>
    brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }),
}
const all: ReadableEncoding[] = ['identity', 'gzip', 'br']
const compressed: ('gzip' | 'br')[] = ['gzip', 'br']

async function read(source: Readable, encoding: ReadableEncoding, maxBytes = cap) {
  return Buffer.concat(await Array.fromAsync(decodedBytes(source, encoding, maxBytes)))
}

/** A source that never ends, giving the same bytes again and again. */
function endless(first: Buffer, next: Buffer) {
  const given = { bytes: 0 }
  function* chunks() {
    for (let chunk = first; ; chunk = next) {
      given.bytes += chunk.length
      yield chunk
    }
  }
  return { source: Readable.from(chunks(), { objectMode: false }), given }
}

test.group('helpers / content_encoding', () => {
  test('reads identity, gzip and brotli bodies', ({ assert }) => {
    assert.equal(readableEncoding(undefined), 'identity')
    assert.equal(readableEncoding(''), 'identity')
    assert.equal(readableEncoding('Identity'), 'identity')
    assert.equal(readableEncoding(' GZIP '), 'gzip')
    assert.equal(readableEncoding('x-gzip'), 'gzip')
    assert.equal(readableEncoding('br'), 'br')
  })

  test('does not read a body encoded with "{$self}"')
    .with(['deflate', 'zstd', 'gzip, gzip', 'gzip, br', 'constructor', 'toString'])
    .run(({ assert }, header) => {
      assert.isNull(readableEncoding(header))
    })

  test('limits a body to its first bytes', async ({ assert }) => {
    const source = Readable.from([Buffer.from('abcd'), Buffer.from('efgh')])

    const chunks = await Array.fromAsync(limitBytes(source, 6))

    assert.equal(Buffer.concat(chunks).toString(), 'abcdef')
    assert.isTrue(source.destroyed)
  })

  test('decodes a {$self} body')
    .with(all)
    .run(async ({ assert }, encoding) => {
      const body = await read(Readable.from([compress[encoding](Buffer.from(text))]), encoding)

      assert.equal(body.toString(), text)
    })

  test('gives what a {$self} body cut short holds')
    .with(compressed)
    .run(async ({ assert }, encoding) => {
      const noise = Buffer.from(Array.from({ length: 20_000 }, (_, i) => (i * i) % 251))
      const whole = compress[encoding](Buffer.concat([Buffer.from(text), noise]))
      const cut = whole.subarray(0, Math.floor(whole.length / 2))

      const body = await read(Readable.from([cut]), encoding)

      assert.isTrue(body.toString('latin1').startsWith(text))
    })

  test('rejects a {$self} body that is not one')
    .with(compressed)
    .run(async ({ assert }, encoding) => {
      await assert.rejects(() => read(Readable.from([Buffer.from('not compressed')]), encoding))
    })

  test('rejects when the source of a {$self} body fails')
    .with(all)
    .run(async ({ assert }, encoding) => {
      const source = new Readable({ read: () => {} })
      setImmediate(() => source.destroy(new Error('cut')))

      await assert.rejects(() => read(source, encoding), 'cut')
    })

  test('stops a {$self} bomb at the cap')
    .with(compressed)
    .run(async ({ assert }, encoding) => {
      const bomb = compress[encoding](Buffer.alloc(64 * 1024 * 1024))
      const source = Readable.from([bomb])
      const decoded = decodedBytes(source, encoding, cap)

      const body = Buffer.concat(await Array.fromAsync(decoded))

      assert.isBelow(bomb.length, 128 * 1024)
      assert.lengthOf(body, cap)
      assert.isTrue(source.destroyed)
    })

  test('stops reading an endless gzip body that expands to nothing', async ({ assert }) => {
    // Header of a gzip file whose name never ends: no byte comes out of it.
    const header = Buffer.from([0x1f, 0x8b, 8, 8, 0, 0, 0, 0, 0, 3])
    const { source, given } = endless(header, Buffer.alloc(1024, 'a'))

    const body = await read(source, 'gzip')

    assert.lengthOf(body, 0)
    // What the source reads ahead is all that comes above the cap.
    assert.isBelow(given.bytes, 3 * cap)
    assert.isTrue(source.destroyed)
  })
})
