import { expect, test } from 'vitest'
import { policyViolations } from './check_dist.mjs'

test('accepts a page that loads its stylesheet from a file', () => {
  expect(policyViolations('index.html', '<link rel="stylesheet" href="/_astro/a.css">')).toEqual([])
})

test('reports a data: URL in a stylesheet', () => {
  expect(policyViolations('a.css', 'src:url(data:font/woff2;base64,AA)')).toEqual(['a data: URL'])
})

test('reports scripts and inline styles in a page', () => {
  expect(policyViolations('index.html', '<script>x()</script><style>a{}</style><p style="color:red">')).toEqual([
    'a script',
    'a <style> element',
    'a style attribute',
  ])
})
