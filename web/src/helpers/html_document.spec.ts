import { expect, test } from 'vitest'
import { brand, colors } from '@calepin/shared'
import { exportStylesheet, htmlDocument } from './html_document'

const input = { title: 'Plan <Q3> & "more"', lang: 'fr', body: '<p>Hello</p>' }

test('starts with a doctype, a charset and the escaped title', () => {
  const html = htmlDocument(input)
  expect(html.startsWith('<!doctype html>\n<html lang="fr">')).toBe(true)
  expect(html).toContain('<meta charset="utf-8">')
  expect(html).toContain('<title>Plan &lt;Q3&gt; &amp; &quot;more&quot;</title>')
  expect(html).toContain('<h1>Plan &lt;Q3&gt; &amp; &quot;more&quot;</h1>')
})

test('inserts the rendered body inside the article', () => {
  expect(htmlDocument(input)).toContain(
    '<article>\n<h1>Plan &lt;Q3&gt; &amp; &quot;more&quot;</h1>\n<p>Hello</p>\n</article>'
  )
})

test('names the product as the generator, from brand.ts', () => {
  expect(htmlDocument(input)).toContain(`<meta name="generator" content="${brand.name}">`)
})

test('embeds a style sheet built from the brand colors only', () => {
  const css = exportStylesheet()
  expect(css).toContain(colors.cream)
  expect(css).toContain(colors.cocoa)
  const hexes = css.match(/#[0-9a-f]{3,8}\b/gi) ?? []
  const palette = new Set(Object.values(colors).map((value) => value.toLowerCase()))
  expect(hexes.every((hex) => palette.has(hex.toLowerCase()))).toBe(true)
})

test('loads no external resource', () => {
  const html = htmlDocument(input)
  expect(html).not.toMatch(/https?:\/\//)
  expect(html).not.toMatch(/<link|<script|@import|url\(/)
})
