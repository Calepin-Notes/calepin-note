import { expect, test } from 'vitest'
import { matchRanges, textBlocks } from './preview_text'

function preview(html: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = html
  return root
}

const found = (html: string, query: string) =>
  matchRanges(textBlocks(preview(html)), query).map((range) => range.toString())

test('finds a phrase cut by bold, a link or inline code', () => {
  expect(found('<p>The launch <strong>party</strong> is near</p>', 'launch party')).toEqual(['launch party'])
  expect(found('<p><a href="#x">launch</a> <code>par</code>ty</p>', 'Launch Party')).toEqual(['launch party'])
})

test('finds several matches over the same text nodes, in order', () => {
  expect(found('<p>ab <b>ab a</b>b<i> ab</i></p>', 'ab')).toEqual(['ab', 'ab', 'ab', 'ab'])
  expect(found('<p>a<b>a</b>a<b>a</b></p>', 'aa')).toEqual(['aa', 'aa'])
})

test('keeps a match inside the text nodes it covers', () => {
  const root = preview('<p>one <b>two</b> three</p>')
  const [range] = matchRanges(textBlocks(root), 'two')

  expect(range?.startContainer).toBe(root.querySelector('b')?.firstChild)
  expect(range?.endContainer).toBe(root.querySelector('b')?.firstChild)
  expect([range?.startOffset, range?.endOffset]).toEqual([0, 3])
})

test('maps accents and emoji back to the right text nodes', () => {
  expect(found('<p>😀 la fe\u0301<em>te du cafe\u0301</em> ici</p>', 'fête du café')).toEqual([
    'fe\u0301te du cafe\u0301',
  ])
})

test('never joins two blocks', () => {
  expect(found('<p>launch</p><p>party</p>', 'launchparty')).toEqual([])
  expect(found('<ul><li>launch<ul><li>party</li></ul></li></ul>', 'launchparty')).toEqual([])
  expect(found('<table><tr><td>launch</td><td>party</td></tr></table>', 'launchparty')).toEqual([])
  expect(found('<ul><li>launch <p>aside</p> party</li></ul>', 'launch  party')).toEqual([])
})

test('reads the lines of colored code as one text, apart from the header of the block', () => {
  const code =
    '<figure class="code-block"><figcaption class="code-block-header"><span>a.ts</span><span>ts</span></figcaption>' +
    '<pre><code><span class="line"><span>const</span> answer = <span>42</span></span>\n<span class="line">next</span></code></pre></figure>'

  expect(found(code, 'const answer = 42')).toEqual(['const answer = 42'])
  expect(found(code, '42 next')).toEqual(['42\nnext'])
  expect(found(code, 'tsts')).toEqual([])
})

test('keeps the labels of a diagram and a formula apart, and skips the hidden MathML', () => {
  expect(
    found('<svg><text><tspan>Start</tspan> <tspan>now</tspan></text><text>End</text></svg>', 'nowend')
  ).toEqual([])
  const formula =
    '<p>x<span class="katex"><span class="katex-mathml">x</span><span class="katex-html"><span>x</span><span>y</span></span></span></p>'
  expect(found(formula, 'x')).toEqual(['x', 'x'])
  expect(found(formula, 'xx')).toEqual([])
  expect(found(formula, 'xy')).toEqual(['xy'])
})

test('returns nothing for an empty query or an empty note', () => {
  expect(found('<p>text</p>', '')).toEqual([])
  expect(found('', 'text')).toEqual([])
})
