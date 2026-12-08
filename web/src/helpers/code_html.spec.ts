import { expect, test } from 'vitest'
import { escapeHtml, plainCodeHtml, tokensToHtml } from './code_html'

test('escapes HTML special characters', () => {
  expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
})

test('wraps each line, dropping the final newline', () => {
  expect(plainCodeHtml('a<b\nc\n')).toBe('<span class="line">a&lt;b</span>\n<span class="line">c</span>')
  expect(plainCodeHtml('')).toBe('<span class="line"></span>')
})

test('renders tokens with color and font style', () => {
  expect(
    tokensToHtml([
      [
        { content: 'const', color: '#D73A49', fontStyle: 3 },
        { content: ' x' },
      ],
      [{ content: '<', color: 'red;background:url(x)' }],
    ])
  ).toBe(
    '<span class="line"><span style="color:#D73A49;font-style:italic;font-weight:bold">const</span> x</span>\n' +
      '<span class="line">&lt;</span>'
  )
})
