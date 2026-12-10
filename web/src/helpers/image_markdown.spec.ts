import { describe, expect, test } from 'vitest'
import {
  altWithSize,
  imageMarkdown,
  imageSyntaxAt,
  removeImageReferences,
  sizeChoiceOf,
} from './image_markdown'

const id = '0190c0de-0000-7000-8000-000000000001'

describe('imageSyntaxAt', () => {
  const line = `before ![cat](attachment:${id}) after`

  test('finds the image around an offset', () => {
    const found = imageSyntaxAt(line, 12)

    expect(found).toMatchObject({ id, alt: 'cat', from: 7 })
    expect(line.slice(found?.altFrom, found?.altTo)).toBe('cat')
    expect(line.slice(found?.from, found?.to)).toBe(`![cat](attachment:${id})`)
  })

  test('includes both ends of the image', () => {
    expect(imageSyntaxAt(line, 7)).not.toBeNull()
    expect(imageSyntaxAt(line, 7 + `![cat](attachment:${id})`.length)).not.toBeNull()
  })

  test('is null outside the image, or for another kind of image', () => {
    expect(imageSyntaxAt(line, 2)).toBeNull()
    expect(imageSyntaxAt('![x](https://example.test/a.png)', 3)).toBeNull()
    expect(imageSyntaxAt('![x](attachment:not-an-id)', 3)).toBeNull()
  })

  test('picks the right image when a line has two', () => {
    const two = `![a](attachment:${id}) ![b](attachment:${id})`

    expect(imageSyntaxAt(two, two.length - 2)?.alt).toBe('b')
  })

  test('accepts an empty alt text', () => {
    expect(imageSyntaxAt(`![](attachment:${id})`, 1)?.alt).toBe('')
  })
})

describe('altWithSize', () => {
  test('adds a preset width before the caption', () => {
    expect(altWithSize('cat', 'medium')).toBe('w:320 cat')
    expect(altWithSize('', 'large')).toBe('w:640')
  })

  test('replaces an existing sizing', () => {
    expect(altWithSize('w:100 h:50 cat', 'small')).toBe('w:160 cat')
  })

  test('original drops the sizing and keeps the caption', () => {
    expect(altWithSize('w:320 h:240 my cat', 'original')).toBe('my cat')
  })
})

describe('sizeChoiceOf', () => {
  test('recognises presets and the original size', () => {
    expect(sizeChoiceOf('cat')).toBe('original')
    expect(sizeChoiceOf('w:160 cat')).toBe('small')
    expect(sizeChoiceOf('w:320')).toBe('medium')
    expect(sizeChoiceOf('w:640 x')).toBe('large')
  })

  test('is null for a custom size', () => {
    expect(sizeChoiceOf('w:321')).toBeNull()
    expect(sizeChoiceOf('w:320 h:240')).toBeNull()
  })
})

test('writes the Markdown reference of an attachment', () => {
  expect(imageMarkdown(id, 'cat')).toBe(`![cat](attachment:${id})`)
})

describe('removeImageReferences', () => {
  const other = '0190c0de-0000-7000-8000-000000000002'

  test('drops a line that held only the image', () => {
    expect(removeImageReferences(`one\n![a](attachment:${id})\ntwo`, id)).toBe('one\ntwo')
  })

  test('keeps the text around an image in a line', () => {
    expect(removeImageReferences(`see ![a](attachment:${id}) here`, id)).toBe('see  here')
  })

  test('removes every reference and leaves other images alone', () => {
    const body = `![a](attachment:${id})\n![b](attachment:${other})\n![c w:320](attachment:${id.toUpperCase()})`

    expect(removeImageReferences(body, id)).toBe(`![b](attachment:${other})`)
  })

  test('leaves a body without the image as it is, blank lines included', () => {
    expect(removeImageReferences('a\n\nb', id)).toBe('a\n\nb')
  })
})
