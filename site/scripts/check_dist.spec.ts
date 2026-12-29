import { expect, test } from 'vitest'
import { missingTimings, policyViolations, previewImagePath } from './check_dist.mjs'

test('accepts a page that loads its stylesheet from a file', () => {
  expect(policyViolations('index.html', '<link rel="stylesheet" href="/_astro/a.css">')).toEqual([])
})

test('reports a data: URL in a stylesheet', () => {
  expect(policyViolations('a.css', 'src:url(data:font/woff2;base64,AA)')).toEqual(['a data: URL'])
})

test('accepts a script loaded from a file of the site', () => {
  expect(policyViolations('index.html', '<script type="module" src="/_astro/copy.js"></script>')).toEqual([])
})

test('reports a script from elsewhere and an event handler attribute', () => {
  for (const address of ['https://example.com/a.js', '//example.com/a.js']) {
    expect(policyViolations('index.html', `<script src="${address}"></script>`)).toEqual([
      'a script that is not a file of the site',
    ])
  }
  expect(policyViolations('index.html', '<p class="a" onclick="x()">')).toEqual(['an event handler attribute'])
})

test('reports inline scripts and styles in a page', () => {
  expect(policyViolations('index.html', '<script>x()</script><style>a{}</style><p style="color:red">')).toEqual([
    'a script that is not a file of the site',
    'a <style> element',
    'a style attribute',
  ])
})

test('accepts timing classes that the stylesheet defines', () => {
  expect(missingTimings('<p class="type [--at:1.6]"></p>', '.\\[--at\\:1\\.6\\]{--at:1.6}')).toEqual([])
})

test('reports a timing class that the stylesheet lacks', () => {
  expect(missingTimings('<p class="type [--at:1.6]"></p><p class="[--at:1]"></p>', '.a{--at:1.65}.b{--at:1}')).toEqual(['1.6'])
})

test('reads a timing that the minifier wrote without its leading zero', () => {
  expect(missingTimings('<p class="[--at:0.9]"></p>', '.a{--at:.9}')).toEqual([])
})

test('finds the preview image of a page, given with its whole address', () => {
  const page = (address: string) => `<meta property="og:image" content="${address}">`

  expect(previewImagePath(page('https://example.com/social/en.png'))).toBe('/social/en.png')
  expect(previewImagePath(page('/social/en.png'))).toBeNull()
  expect(previewImagePath('<title>No preview</title>')).toBeNull()
})
