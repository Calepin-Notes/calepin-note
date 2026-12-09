import { expect, test } from 'vitest'
import { escapeHtml, fromDualTheme, plainCodeHtml, tokensToHtml } from './code_html'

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
      [{ content: 'const', color: '#D73A49', fontStyle: 3 }, { content: ' x' }],
      [{ content: '<', color: 'red;background:url(x)' }],
    ])
  ).toBe(
    '<span class="line"><span style="color:#D73A49;font-style:italic;font-weight:bold">const</span> x</span>\n' +
      '<span class="line">&lt;</span>'
  )
})

test('adds the dark theme color as a variable', () => {
  expect(tokensToHtml([[{ content: 'x', color: '#D73A49', darkColor: '#F97583' }]])).toBe(
    '<span class="line"><span style="color:#D73A49;--shiki-dark:#F97583">x</span></span>'
  )
})

test('drops a dark color that is not a hex value', () => {
  expect(tokensToHtml([[{ content: 'x', color: '#D73A49', darkColor: 'red;background:url(x)' }]])).toBe(
    '<span class="line"><span style="color:#D73A49">x</span></span>'
  )
})

test('takes the light style and both colors of a dual-theme token', () => {
  const token = fromDualTheme({
    content: 'if',
    variants: { light: { color: '#D73A49', fontStyle: 2 }, dark: { color: '#F97583', fontStyle: 2 } },
  })

  expect(token).toEqual({ content: 'if', color: '#D73A49', darkColor: '#F97583', fontStyle: 2 })
})

test('reads a dual-theme token without variants or with an unset font style', () => {
  expect(fromDualTheme({ content: 'x', variants: {} })).toEqual({
    content: 'x',
    color: undefined,
    darkColor: undefined,
    fontStyle: 0,
  })
  expect(fromDualTheme({ content: 'x', variants: { light: { fontStyle: -1 } } }).fontStyle).toBe(0)
})
