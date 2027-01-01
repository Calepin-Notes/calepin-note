// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { githubSnippetTestLabels } from './test_labels'
import type { PreviewLabels } from './env'
import { htmlDocument } from '@/helpers/html_document'
import { renderExportHtml, staticExportHtml } from './export_html'
import { loadGithubSnippets } from './github_snippets'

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

const snippets = vi.hoisted(() => ({ rows: new Map<string, unknown>(), known: new Map<string, unknown>() }))

vi.mock('./github_snippets', () => ({
  cachedGithubSnippet: vi.fn((link: { path: string }) => snippets.known.get(link.path) ?? null),
  // The local cache only: what it holds becomes known, nothing else does.
  loadGithubSnippets: vi.fn(async (links: { path: string }[]) => {
    for (const { path } of links) {
      const row = snippets.rows.get(path)
      if (row) snippets.known.set(path, row)
    }
  }),
}))

beforeEach(() => {
  snippets.rows.clear()
  snippets.known.clear()
  vi.mocked(loadGithubSnippets).mockClear()
})

const fakeDiagram = async (source: string) => `<svg data-test="diagram">${source.length}</svg>`

const dom = (html: string) => {
  const root = document.createElement('div')
  root.innerHTML = html
  return root
}

const render = (body: string) => renderExportHtml(body, { labels, drawDiagram: fakeDiagram })

test('keeps code blocks without the copy button', async () => {
  const root = dom(await render('```text title="notes.txt"\nhello\n```'))
  expect(root.querySelector('pre code')?.textContent).toBe('hello')
  expect(root.querySelector('.code-block-title')?.textContent).toBe('notes.txt')
  expect(root.querySelector('button')).toBeNull()
})

test('keeps lists without the button that converts them', async () => {
  const root = dom(await render('- a\n- b'))
  expect(root.querySelectorAll('li')).toHaveLength(2)
  expect(root.querySelector('.list-convert')).toBeNull()
})

test('highlights code with Shiki colors', async () => {
  const root = dom(await render('```ts\nconst answer = 42\n```'))
  expect(root.querySelector('pre code span[class^="syntax-"]')).not.toBeNull()
})

test('tries once more a code block that a busy device left without colors', async () => {
  let now = 0
  // Each reading of the clock takes longer than the limit of a line, the first three times.
  vi.spyOn(Date, 'now').mockImplementation(() => (now += now < 1_800 ? 600 : 0))

  const html = await render('```ts\nexport class Slow {}\n```')

  vi.mocked(Date.now).mockRestore()
  expect(html).toContain('<span class="syntax-keyword">class</span>')
})

test('keeps math as MathML only, which needs no style sheet or font', async () => {
  const root = dom(await render('Inline $a^2$ and\n\n$$\nE = mc^2\n$$'))
  expect(root.querySelectorAll('math')).toHaveLength(2)
  expect(root.querySelector('.katex-html')).toBeNull()
})

test('draws Mermaid diagrams as inline SVG without the zoom toolbar', async () => {
  const root = dom(await render('```mermaid\ngraph TD; A-->B\n```'))
  expect(root.querySelector('svg[data-test="diagram"]')).not.toBeNull()
  expect(root.querySelector('.diagram-toolbar')).toBeNull()
  expect(root.querySelector('.diagram-source')).toBeNull()
  expect(root.querySelector('[tabindex]')).toBeNull()
})

test('keeps the diagram source as code when Mermaid fails', async () => {
  const html = await staticExportHtml(
    '<figure class="diagram"><div class="diagram-canvas"><pre class="diagram-source">bad &lt;graph&gt;</pre></div></figure>',
    () => Promise.reject(new Error('parse error'))
  )
  expect(dom(html).querySelector('pre code')?.textContent).toBe('bad <graph>')
})

test('makes task checkboxes read-only and drops app attributes', async () => {
  const root = dom(await render('- [x] done\n- [ ] todo'))
  const boxes = [...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
  expect(boxes.map((box) => box.disabled)).toEqual([true, true])
  expect(root.querySelector('[data-source-line]')).toBeNull()
})

test('keeps the preview sanitizer: no script or event handler', async () => {
  const root = dom(await render('<script>alert(1)</script><img src="x.png" onerror="alert(1)">'))
  expect(root.querySelector('script')).toBeNull()
  expect(root.querySelector('img')?.getAttribute('onerror')).toBeNull()
})

test('renders an empty body as empty HTML', async () => {
  expect(await render('')).toBe('')
})

test('a hostile title and body leave no script nor event handler in the exported document', async () => {
  const body = await render(
    '<img src=x onerror=alert(1)>\n\n<script>alert(2)</script>\n\n<a href="javascript:alert(3)">x</a>'
  )
  const html = htmlDocument({ title: '</title><script>alert(1)</script>', lang: 'en', body })
  const parsed = new DOMParser().parseFromString(html, 'text/html')

  const handlers = [...parsed.querySelectorAll('*')].flatMap((element) =>
    element.getAttributeNames().filter((name) => name.startsWith('on'))
  )
  expect(parsed.querySelector('script')).toBeNull()
  expect(handlers).toEqual([])
  expect(parsed.querySelector('a[href^="javascript:"]')).toBeNull()
  expect(parsed.querySelector('meta[http-equiv="Content-Security-Policy"]')).not.toBeNull()
})

test('a note whose text starts with its title exports it once', async () => {
  const heading = async (body: string) => {
    const html = htmlDocument({ title: 'Weekly plan', lang: 'en', body: await render(body) })
    return [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('h1')].map(
      (element) => element.textContent
    )
  }

  expect(await heading('# Weekly *plan*\n\nText')).toEqual(['Weekly plan'])
  expect(await heading('Weekly plan\n===\n\nText')).toEqual(['Weekly plan'])
  expect(await heading('# Goals\n\nText')).toEqual(['Weekly plan', 'Goals'])
})

const imageId = '0190c0de-0000-7000-8000-000000000001'

test('embeds an attachment image as a data URI and drops the preview-only attributes', async () => {
  const html = await renderExportHtml(`![my cat](attachment:${imageId})`, {
    labels,
    resolveImage: async (id) => (id === imageId ? 'data:image/webp;base64,QQ==' : null),
  })
  const image = dom(html).querySelector('img')

  expect(image?.getAttribute('src')).toBe('data:image/webp;base64,QQ==')
  expect(image?.getAttribute('alt')).toBe('my cat')
  for (const name of ['data-attachment-id', 'data-action', 'role', 'tabindex', 'aria-label']) {
    expect(image?.hasAttribute(name)).toBe(false)
  }
})

test('keeps the size of an embedded image', async () => {
  const html = await renderExportHtml(`![w:320 cat](attachment:${imageId})`, {
    labels,
    resolveImage: async () => 'data:image/webp;base64,QQ==',
  })

  expect(dom(html).querySelector('img')?.getAttribute('width')).toBe('320')
})

test('leaves only the alt text for an image whose file is not available', async () => {
  const html = await renderExportHtml(`![gone](attachment:${imageId})`, { labels })
  const image = dom(html).querySelector('img')

  expect(image?.hasAttribute('src')).toBe(false)
  expect(image?.getAttribute('alt')).toBe('gone')
})

test('resolves each attachment once even when it appears several times', async () => {
  const resolveImage = vi.fn(async () => 'data:image/webp;base64,QQ==')

  const html = await renderExportHtml(`![a](attachment:${imageId})\n\n![b](attachment:${imageId})`, {
    labels,
    resolveImage,
  })

  expect(resolveImage).toHaveBeenCalledTimes(1)
  expect([...dom(html).querySelectorAll('img')].map((image) => image.getAttribute('src'))).toEqual([
    'data:image/webp;base64,QQ==',
    'data:image/webp;base64,QQ==',
  ])
})

const permalink = 'https://github.com/acme/tools/blob/main/a.ts#L5-L6'

test('embeds a GitHub snippet of the local cache as code, with its link and no button', async () => {
  snippets.rows.set('a.ts', {
    status: 'loaded',
    snippet: { code: 'const a = 1\nconst b = 2', startLine: 5, endLine: 6, truncated: false },
  })

  const root = dom(await render(`intro\n\n${permalink}`))

  expect(vi.mocked(loadGithubSnippets).mock.calls[0]?.[1]).toEqual({ network: false })
  const figure = root.querySelector('figure.github-snippet')
  expect(figure?.querySelector('pre code')?.textContent).toBe('const a = 1\nconst b = 2')
  expect(figure?.querySelector('figcaption a')?.getAttribute('href')).toBe(permalink)
  expect(figure?.querySelector('.github-snippet-file')?.textContent).toBe('a.ts · L5-L6')
  expect(figure?.querySelector('pre')?.getAttribute('style')).toContain('code-line 4')
  expect(root.querySelector('button, [data-source-line], [data-action]')).toBeNull()
})

test('leaves a GitHub link that is not cached as a plain link', async () => {
  const root = dom(await render(permalink))

  expect(root.querySelector('.github-snippet')).toBeNull()
  expect(root.querySelector('p > a')?.getAttribute('href')).toBe(permalink)
})

test('a failed or pending snippet is exported as a plain link too', async () => {
  snippets.known.set('a.ts', { status: 'failed', reason: 'not_found' })

  const root = dom(await render(permalink))

  expect(root.querySelector('.github-snippet')).toBeNull()
  expect(root.querySelector('p > a')?.getAttribute('href')).toBe(permalink)
})

test('does not look for snippets in a note without such a link', async () => {
  await render('just text')

  expect(loadGithubSnippets).not.toHaveBeenCalled()
})

test('with the setting off, a cached GitHub snippet is exported as a plain link and the cache is not read', async () => {
  snippets.rows.set('a.ts', {
    status: 'loaded',
    snippet: { code: 'const a = 1', startLine: 5, endLine: 5, truncated: false },
  })

  const html = await renderExportHtml(permalink, { labels, drawDiagram: fakeDiagram, githubSnippets: false })
  const root = dom(html)

  expect(root.querySelector('.github-snippet')).toBeNull()
  expect(root.querySelector('p > a')?.getAttribute('href')).toBe(permalink)
  expect(loadGithubSnippets).not.toHaveBeenCalled()
})
