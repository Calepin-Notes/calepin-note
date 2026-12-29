import { expect, test } from 'vitest'
import { withoutInlineFormatting } from './plain_markdown'

test.each([
  ['bold', 'launch **party** now', 'launch party now'],
  ['italic', 'launch *party* and _more_', 'launch party and more'],
  ['bold in underscores, struck text', '__launch__ ~~party~~', 'launch party'],
  ['nested emphasis', '***launch* party** *and **more***', 'launch party and more'],
  ['a word cut by bold', 'laun**ch** party', 'launch party'],
  ['inline code', 'run `launch party` or ``a`b``', 'run launch party or a`b'],
  ['a link', 'The [launch](https://example.com/a_(b)) party', 'The launch party'],
  ['formatting inside a link', '[the **launch**](calepin://note/1) party', 'the launch party'],
  ['a reference link', 'the [launch][ref] party', 'the launch party'],
  ['an image and its link', '[![launch](a.png)](b) party', 'launch party'],
  ['an escaped character', String.raw`launch \*party\*`, 'launch *party*'],
  ['formatting over a line break', '**launch\nparty**', 'launch\nparty'],
])('drops the marks of %s', (_name, body, plain) => {
  expect(withoutInlineFormatting(body)).toBe(plain)
})

test.each([
  'plain text',
  'snake_case_name and 2 * 3 * 4',
  '* a\n* b\n- [ ] task [^1]',
  '**never closed',
  '- *one\n- two*',
  'a *b\n\nc* d',
  '**\n** ** ~ ~~',
  'a ` b [x] (y)',
])('leaves %j alone', (body) => {
  expect(withoutInlineFormatting(body)).toBe(body)
})

test('leaves what is written as code alone', () => {
  expect(withoutInlineFormatting('`a **b**` **c**')).toBe('a **b** c')
  expect(withoutInlineFormatting('**a**\n```\n**b** `c`\n```\n**d**')).toBe('a\n```\n**b** `c`\n```\nd')
})

test('reads hostile text in linear time', () => {
  const pieces = ['*', '**a ', '_a', '[', '![', '](', '[a](', '`a', '``a`', '\\', '~~', ']', '[a][', '*a_']
  const slowest = (length: number) =>
    Math.max(
      ...pieces.map((piece) => {
        const text = piece.repeat(length / piece.length)
        const start = performance.now()
        withoutInlineFormatting(text)
        return performance.now() - start
      })
    )

  slowest(20_000)
  // Quadratic, 400,000 characters would take many seconds.
  expect(slowest(400_000)).toBeLessThan(1500)
})
