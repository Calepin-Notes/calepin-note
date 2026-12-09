// @vitest-environment jsdom
import { beforeAll, expect, test } from 'vitest'
import { loadMath } from './math'
import { renderMarkdown } from './renderer'
import type { PreviewLabels } from './env'

const labels: PreviewLabels = {
  copy: 'Copy',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  resetZoom: 'Reset',
  fullscreen: 'Full screen',
  alerts: { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' },
}

beforeAll(loadMath)

const render = (source: string, highlight?: (code: string, lang: string) => string | null) =>
  renderMarkdown(source, { labels, highlight })

const dom = (html: string) => {
  const root = document.createElement('div')
  root.innerHTML = html
  return root
}

test('renders GitHub tables with alignment', () => {
  const root = dom(render('| a | b |\n| :-: | --: |\n| 1 | 2 |').html)
  expect(root.querySelectorAll('td')).toHaveLength(2)
  expect(root.querySelector('th')?.getAttribute('style')).toContain('center')
})

test('renders task lists with clickable checkboxes and source lines', () => {
  const root = dom(render('- [x] done\n- [ ] todo').html)
  const boxes = root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
  expect(boxes).toHaveLength(2)
  expect(boxes[0]?.checked).toBe(true)
  expect(boxes[1]?.disabled).toBe(false)
  expect(boxes[1]?.closest('[data-source-line]')?.getAttribute('data-source-line')).toBe('2')
})

test('renders strikethrough, subscript, superscript and footnotes', () => {
  const html = render('~~old~~ H~2~O x^2^ text[^1]\n\n[^1]: The note.').html
  expect(html).toContain('<s>old</s>')
  expect(html).toContain('<sub>2</sub>')
  expect(html).toContain('<sup>2</sup>')
  expect(dom(html).querySelector('.footnotes')?.textContent).toContain('The note.')
})

test('hides HTML comments and keeps mark', () => {
  const html = render('a <!-- secret --> <mark>hi</mark>\n\n<!--\nblock\n-->').html
  expect(html).not.toContain('secret')
  expect(html).not.toContain('block')
  expect(html).toContain('<mark>hi</mark>')
})

test('renders localized GitHub alerts', () => {
  const root = dom(render('> [!WARNING]\n> Careful').html)
  expect(root.querySelector('.markdown-alert-warning .markdown-alert-title')?.textContent).toBe('Warning')
})

test('renders inline and block math', () => {
  const root = dom(render('Inline $x^2$\n\n$$\nE = mc^2 \\tag{1}\n$$').html)
  expect(root.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(2)
  expect(root.querySelector('.katex-display')).not.toBeNull()
})

test('renders code blocks with a title, a copy button and numbered lines', () => {
  const result = render('```ts title=app.ts\nconst a = 1\nconst b = 2\n```')
  const root = dom(result.html)
  expect(root.querySelector('.code-block-title')?.textContent).toBe('app.ts')
  expect(root.querySelector('[data-action="copy-code"]')?.getAttribute('aria-label')).toBe('Copy')
  expect(root.querySelectorAll('pre .line')).toHaveLength(2)
  expect(result.codeBlocks).toEqual([{ code: 'const a = 1\nconst b = 2\n', lang: 'ts' }])
})

test('uses cached highlighting when available', () => {
  const html = render(
    '```js\nx\n```',
    () => '<span class="line"><span style="color:#123456">x</span></span>'
  ).html
  expect(html).toContain('color:#123456')
})

test('renders mermaid blocks as diagrams with controls', () => {
  const root = dom(render('```mermaid\ngraph TD; A-->B\n```').html)
  expect(root.querySelector('.diagram .diagram-source')?.textContent).toBe('graph TD; A-->B\n')
  expect(root.querySelectorAll('.diagram-toolbar button')).toHaveLength(4)
})

test('adds a swatch to color literals in inline code', () => {
  const root = dom(render('`#E8573A` and `nope`').html)
  expect(root.querySelectorAll('.color-swatch')).toHaveLength(1)
})

test('gives headings unique anchors', () => {
  const root = dom(render('# Intro\n## Intro').html)
  expect([...root.querySelectorAll('h1, h2')].map((heading) => heading.id)).toEqual([
    'user-content-intro',
    'user-content-intro-1',
  ])
})

test('keeps the anchor of a heading named like a document property', () => {
  const root = dom(render('# Title\n## Links').html)
  expect([...root.querySelectorAll('h1, h2')].map((heading) => heading.id)).toEqual([
    'user-content-title',
    'user-content-links',
  ])
})

test('removes inline styles from raw HTML but keeps those it generates', () => {
  const html = render('<a href="https://x.test" style="position:fixed;inset:0">x</a> `#E8573A` $x^2$').html
  const root = dom(html)
  expect(root.querySelector('a')?.hasAttribute('style')).toBe(false)
  expect(root.querySelector('.color-swatch')?.getAttribute('style')).toContain('background-color')
  expect(root.querySelector('.katex [style]')).not.toBeNull()
  expect(html).not.toContain('data-trust')
})

test('drops the attributes the preview acts on from raw HTML', () => {
  const root = dom(
    render('<span data-source-line="12" data-action="copy-code" data-note-id="x">a</span>').html
  )
  const span = root.querySelector('span')
  expect(span?.attributes).toHaveLength(0)
})

test('forces rel on links that raw HTML opens in a new tab', () => {
  const root = dom(render('<a href="https://x.test" target="_blank">x</a>').html)
  expect(root.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer')
})

test('renders a link with a malformed escape instead of failing', () => {
  const root = dom(render('[x](calepin://note/abc#%E0)').html)
  expect(root.querySelector('a.note-link')?.getAttribute('data-note-id')).toBe('abc')
})

test('marks note links and opens external links in a new tab', () => {
  const root = dom(render('[n](calepin://note/abc#L2) [e](https://example.test)').html)
  expect(root.querySelector('a.note-link')?.getAttribute('data-note-id')).toBe('abc')
  expect(root.querySelector('a[target="_blank"]')?.getAttribute('rel')).toBe('noopener noreferrer')
})

test('strips scripts, event handlers and javascript URLs', () => {
  const html = render(
    '<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n[x](javascript:alert(1)) <a href="javascript:alert(1)">y</a>'
  ).html
  expect(html).not.toContain('<script')
  expect(html).not.toContain('onerror')
  expect(html).not.toContain('href="javascript:')
})

test('renders an empty note as nothing', () => {
  expect(render('').html).toBe('')
})
