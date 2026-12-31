import { assert, describe, test } from 'vitest'
import { detectImageMimeType } from './image_signature.js'

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0))
const bytes = (...parts: number[][]) => new Uint8Array([...parts.flat(), 7, 7, 7, 7])

describe('detectImageMimeType', () => {
  test('recognises each accepted type from its first bytes', () => {
    assert.equal(
      detectImageMimeType(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      'image/png'
    )
    assert.equal(detectImageMimeType(bytes([0xff, 0xd8, 0xff])), 'image/jpeg')
    assert.equal(detectImageMimeType(bytes(ascii('GIF89a'))), 'image/gif')
    assert.equal(detectImageMimeType(bytes(ascii('GIF87a'))), 'image/gif')
    assert.equal(
      detectImageMimeType(bytes(ascii('RIFF'), [0, 0, 0, 0], ascii('WEBP'))),
      'image/webp'
    )
  })

  test('refuses text, SVG, an empty file and a bare RIFF container', () => {
    assert.isNull(detectImageMimeType(bytes(ascii('<svg xmlns="http://www.w3.org/2000/svg"/>'))))
    assert.isNull(detectImageMimeType(bytes(ascii('<script>1</script>'))))
    assert.isNull(detectImageMimeType(new Uint8Array()))
    assert.isNull(detectImageMimeType(bytes(ascii('RIFF'), [0, 0, 0, 0], ascii('WAVE'))))
  })
})
