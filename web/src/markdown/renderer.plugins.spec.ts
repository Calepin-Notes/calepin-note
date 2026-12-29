// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import type { MarkdownIt } from 'markdown-it'
import { renderMarkdown, type OwnedMarkdownRule, type PluginMarkdown } from './renderer'
import { githubSnippetTestLabels } from './test_labels'
import type { PreviewLabels } from './env'

const labels: PreviewLabels = {
  copy: 'Copy',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  resetZoom: 'Reset',
  fullscreen: 'Full screen',
  diagram: 'Diagram',
  openImage: 'Open image',
  alerts: { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' },
  githubSnippet: githubSnippetTestLabels,
}

const owner = { id: 'p', name: 'P' }

afterEach(() => {
  vi.restoreAllMocks()
})

function plugins(...rules: ((md: MarkdownIt) => void)[]) {
  const owned: OwnedMarkdownRule[] = rules.map((rule) => ({ owner, rule }))
  const report = vi.fn<PluginMarkdown['report']>()
  return { rules: owned, report }
}

/** A rule writing `text` for every `==…==` span: an inline rule a plugin might add. */
function highlightRule(html: string) {
  return (md: MarkdownIt) => {
    md.core.ruler.push('test_plugin', (state) => {
      for (const token of state.tokens) {
        if (token.type !== 'inline') continue
        token.children = (token.children ?? []).map((child) => {
          if (child.type !== 'text' || !child.content.includes('==')) return child
          const replaced = new state.Token('html_inline', '', 0)
          replaced.content = html
          return replaced
        })
      }
    })
  }
}

test("applies a plugin's rule after the app's own", () => {
  const result = renderMarkdown('a ==b==', { labels, plugins: plugins(highlightRule('<mark>b</mark>')) })

  expect(result.html).toContain('<mark>b</mark>')
})

test('leaves renders without plugins as they were', () => {
  const result = renderMarkdown('a ==b==', { labels })

  expect(result.html).not.toContain('<mark>')
})

test("sanitizes a rule's output like a note's raw HTML", () => {
  const html =
    '<img src="x" onerror="alert(1)"><script>alert(2)</script><button data-action="toggle-task">x</button>'

  const result = renderMarkdown('==x==', { labels, plugins: plugins(highlightRule(html)) })

  expect(result.html).not.toContain('onerror')
  expect(result.html).not.toContain('<script')
  expect(result.html).not.toContain('data-action')
})

test('renders with the app rules when a plugin rule throws on the note', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const throwing = (md: MarkdownIt) => {
    md.core.ruler.push('broken', () => {
      throw new Error('broken')
    })
  }

  const result = renderMarkdown('# Title', { labels, plugins: plugins(throwing) })

  expect(result.html).toContain('Title')
})

test('reports a rule that throws while installing and keeps the others', () => {
  const failing = () => {
    throw new Error('install')
  }
  const markdown = plugins(failing, highlightRule('<mark>ok</mark>'))

  const result = renderMarkdown('==x==', { labels, plugins: markdown })

  expect(markdown.report).toHaveBeenCalledWith(owner, expect.any(Error))
  expect(result.html).toContain('<mark>ok</mark>')
})

test('lists the code blocks met with the plugins rules', () => {
  const result = renderMarkdown('```js\nx\n```', { labels, plugins: plugins(highlightRule('')) })

  expect(result.codeBlocks).toEqual([{ code: 'x\n', lang: 'js' }])
})
