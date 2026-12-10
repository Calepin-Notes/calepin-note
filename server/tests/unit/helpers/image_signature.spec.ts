import { test } from '@japa/runner'
import { detectImageMimeType } from '#helpers/image_signature'
import { imageBytes } from '#tests/utils/attachments'

test.group('detectImageMimeType', () => {
  test('recognises each accepted type from its first bytes', ({ assert }) => {
    assert.equal(detectImageMimeType(imageBytes('image/png')), 'image/png')
    assert.equal(detectImageMimeType(imageBytes('image/jpeg')), 'image/jpeg')
    assert.equal(detectImageMimeType(imageBytes('image/gif')), 'image/gif')
    assert.equal(detectImageMimeType(imageBytes('image/webp')), 'image/webp')
    assert.equal(detectImageMimeType(Buffer.from('GIF87a....')), 'image/gif')
  })

  test('refuses text, SVG, an empty file and a bare RIFF container', ({ assert }) => {
    assert.isNull(detectImageMimeType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')))
    assert.isNull(detectImageMimeType(Buffer.from('<script>1</script>')))
    assert.isNull(detectImageMimeType(Buffer.alloc(0)))
    assert.isNull(
      detectImageMimeType(
        Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE')])
      )
    )
  })
})
