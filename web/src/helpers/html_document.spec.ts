import { expect, test } from 'vitest'
import { alertTokens, brand, codePalettes, colors, contrastRatio, lightColors } from '@calepin/shared'
import {
  EXPORT_CONTENT_SECURITY_POLICY,
  exportStylesheet,
  htmlDocument,
  startsWithTitle,
} from './html_document'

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

test('does not repeat a title the body starts with', () => {
  const body = '<h1 id="user-content-plan">Plan</h1>\n<p>Hello</p>'
  const html = htmlDocument({ ...input, title: 'Plan', body })

  expect(html).toContain('<title>Plan</title>')
  expect(html).toContain(`<article>\n${body}\n</article>`)
  expect(html.match(/<h1/g)).toHaveLength(1)
})

test('recognizes the title whatever its formatting, white space and entities', () => {
  expect(startsWithTitle('<h1>The <strong>big</strong>\nplan</h1>', ' The big  plan ')).toBe(true)
  expect(startsWithTitle('\n<!-- draft -->\n<h1>A &amp; B</h1>', 'A & B')).toBe(true)
})

test('keeps the title above any other start', () => {
  expect(startsWithTitle('<h1>Another plan</h1>', 'Plan')).toBe(false)
  expect(startsWithTitle('<h2>Plan</h2>', 'Plan')).toBe(false)
  expect(startsWithTitle('<p>Intro</p><h1>Plan</h1>', 'Plan')).toBe(false)
  expect(startsWithTitle('Intro <h1>Plan</h1>', 'Plan')).toBe(false)
  expect(startsWithTitle('<p><img src="x.png" alt=""></p><h1>Plan</h1>', 'Plan')).toBe(false)
  expect(startsWithTitle('', 'Plan')).toBe(false)
})

test('names the product as the generator, from brand.ts', () => {
  expect(htmlDocument(input)).toContain(`<meta name="generator" content="${brand.name}">`)
})

test('embeds a style sheet built from the brand colors only', () => {
  const css = exportStylesheet()
  expect(css).toContain(colors.page)
  expect(css).toContain(colors.ink)
  const hexes = css.match(/#[0-9a-f]{3,8}\b/gi) ?? []
  const palette = new Set(
    [...Object.values(lightColors), ...Object.values(codePalettes.light)].map((value) => value.toLowerCase())
  )
  expect(hexes.every((hex) => palette.has(hex.toLowerCase()))).toBe(true)
})

test('gives each kind of alert the bar color it has in the preview', () => {
  const css = exportStylesheet()
  for (const [kind, token] of Object.entries(alertTokens)) {
    expect(css).toContain(`.markdown-alert-${kind}{border-left-color:${lightColors[token]}}`)
    expect(contrastRatio(lightColors[token], colors.page)).toBeGreaterThanOrEqual(3)
  }
})

test('writes links in the text color where the accent is under 4.5:1 (surface-muted, sun)', () => {
  expect(contrastRatio(colors['accent-strong'], colors['surface-muted'])).toBeLessThan(4.5)
  expect(exportStylesheet()).toContain(
    `mark a,.markdown-alert a,:not(pre)>code a,a code{color:${colors.ink}}`
  )
})

test('loads no external resource', () => {
  const html = htmlDocument(input)
  expect(html).not.toMatch(/https?:\/\//)
  expect(html).not.toMatch(/<link|<script|@import|url\(/)
})

test('forbids scripts and remote loads through a Content Security Policy before any content', () => {
  const html = htmlDocument(input)
  const policy = `<meta http-equiv="Content-Security-Policy" content="${EXPORT_CONTENT_SECURITY_POLICY}">`

  expect(EXPORT_CONTENT_SECURITY_POLICY).toBe(
    "default-src 'none'; style-src 'unsafe-inline'; img-src * data:"
  )
  expect(html).toContain(policy)
  expect(html.indexOf(policy)).toBeLessThan(html.indexOf('<title>'))
  expect(html.indexOf(policy)).toBeLessThan(html.indexOf('<style>'))
})

test('escapes a hostile title in the head and the heading', () => {
  const html = htmlDocument({ ...input, title: '</title><script>alert(1)</script>' })
  const parsed = new DOMParser().parseFromString(html, 'text/html')

  expect(parsed.querySelector('script')).toBeNull()
  expect(parsed.title).toBe('</title><script>alert(1)</script>')
  expect(parsed.querySelector('h1')?.textContent).toBe('</title><script>alert(1)</script>')
})
