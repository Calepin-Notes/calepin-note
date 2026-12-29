import { expect, test } from 'vitest'
import { escapeHtml, plainCodeHtml, tokensToHtml } from './code_html'

test('escapes HTML special characters', () => {
  expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
})

test('wraps each line, dropping the final newline', () => {
  expect(plainCodeHtml('a<b\nc\n')).toBe('<span class="line">a&lt;b</span>\n<span class="line">c</span>')
  expect(plainCodeHtml('')).toBe('<span class="line"></span>')
})

test('writes the role of a token as a class and its font style inline', () => {
  expect(
    tokensToHtml([
      [{ content: 'const', role: 'keyword' }, { content: ' x' }],
      [{ content: '# <T>', role: 'function', fontStyle: 3 }],
    ])
  ).toBe(
    '<span class="line"><span class="syntax-keyword">const</span> x</span>\n' +
      '<span class="line"><span class="syntax-function" style="font-style:italic;font-weight:bold"># &lt;T&gt;</span></span>'
  )
})

test('leaves a token without role nor style bare, an unset font style included', () => {
  expect(tokensToHtml([[{ content: 'x', role: null, fontStyle: -1 }]])).toBe('<span class="line">x</span>')
})
