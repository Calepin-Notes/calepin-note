// @vitest-environment jsdom
import { expect, test } from 'vitest'
import type { GithubPermalink } from '@calepin/shared'
import type { GithubSnippetState } from '@/helpers/github_snippets'
import type { PreviewLabels } from './env'
import { renderMarkdown } from './renderer'
import { githubSnippetTestLabels } from './test_labels'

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

const url = 'https://github.com/acme/tools/blob/main/src/main.ts#L10-L11'
const pending: GithubSnippetState = { status: 'pending' }
const loaded = (code = 'const a = 1\nconst b = 2', truncated = false): GithubSnippetState => ({
  status: 'loaded',
  snippet: { code, startLine: 10, endLine: 11, truncated },
})

function render(source: string, state: GithubSnippetState | null = pending) {
  const result = renderMarkdown(source, { labels, githubSnippet: () => state })
  const root = document.createElement('div')
  root.innerHTML = result.html
  return { ...result, root, snippets: root.querySelectorAll('.github-snippet') }
}

test.each([
  ['a bare URL', url],
  ['an autolink', `<${url}>`],
  ['a named link', `[the entry point](${url})`],
  ['a paragraph between others', `before\n\n${url}\n\nafter`],
  ['a list item made of the link', `- ${url}\n- other`],
  ['a paragraph of its own in a list item', `- intro\n\n  ${url}`],
  ['a quote', `> ${url}`],
  ['an alert', `> [!NOTE]\n> text\n>\n> ${url}`],
  ['a link to one line', 'https://github.com/acme/tools/blob/main/src/main.ts#L10'],
])('shows %s as a snippet', (_name, source) => {
  const { snippets, githubLinks } = render(source)

  expect(snippets).toHaveLength(1)
  expect(githubLinks).toHaveLength(1)
  expect(githubLinks[0]).toMatchObject({ owner: 'acme', repo: 'tools', ref: 'main', path: 'src/main.ts' })
})

test.each([
  ['a link in a sentence', `see ${url} for details`],
  ['a link followed by text', `[code](${url}) is here`],
  ['two links', `${url} ${url}`],
  ['a link on a line of a longer paragraph', `intro\n${url}`],
  ['a list item with other text', `- see ${url}`],
  ['a task item', `- [ ] ${url}`],
  ['a heading', `# ${url}`],
  ['a table cell', `| a |\n| - |\n| ${url} |`],
  ['a link in emphasis', `**${url}**`],
  ['a file without lines', 'https://github.com/acme/tools/blob/main/src/main.ts'],
  ['another host', 'https://github.com.evil.test/acme/tools/blob/main/src/main.ts#L1'],
  ['inline code', `\`${url}\``],
  ['a code block', `\`\`\`\n${url}\n\`\`\``],
])('leaves %s as it is', (_name, source) => {
  const { snippets, githubLinks } = render(source)

  expect(snippets).toHaveLength(0)
  expect(githubLinks).toHaveLength(0)
})

test('keeps an ordinary link when nothing is asked of the snippet', () => {
  const { root, snippets, githubLinks } = render(url, null)

  expect(snippets).toHaveLength(0)
  expect(root.querySelector('p > a')?.getAttribute('href')).toBe(url)
  // Still listed, so the loader can look for it.
  expect(githubLinks).toHaveLength(1)
})

test('without a snippet lookup, the link stays a link', () => {
  const html = renderMarkdown(url, { labels }).html

  expect(html).toContain('<p')
  expect(html).not.toContain('github-snippet')
})

test('shows the loaded code like a fenced block, numbered from its first line', () => {
  const { root } = render(`intro\n\n${url}`, loaded())

  const figure = root.querySelector('figure.code-block.github-snippet')
  expect(figure?.getAttribute('data-source-line')).toBe('3')
  expect([...(figure?.querySelectorAll('pre code .line') ?? [])].map((line) => line.textContent)).toEqual([
    'const a = 1',
    'const b = 2',
  ])
  expect(figure?.querySelector('pre')?.getAttribute('style')).toBe('counter-reset: code-line 9')
  expect(figure?.querySelector('[data-action="copy-code"]')?.getAttribute('aria-label')).toBe('Copy')
  expect(root.innerHTML).not.toContain('data-trust')
})

test('the header names the file, the lines and the repository, and links to GitHub', () => {
  const { root } = render(url, loaded())

  const link = root.querySelector('.github-snippet figcaption a')
  expect(link?.getAttribute('href')).toBe(url)
  expect(link?.getAttribute('target')).toBe('_blank')
  expect(link?.getAttribute('rel')).toBe('noopener noreferrer')
  expect(link?.getAttribute('title')).toBe('Open on GitHub')
  expect(link?.querySelector('.github-snippet-file')?.textContent).toBe('main.ts · L10-L11')
  expect(link?.querySelector('.github-snippet-repo')?.textContent).toBe('acme/tools')
  expect(root.querySelector('.github-snippet-note')).toBeNull()
})

test('the range shown is the one actually loaded, with a notice when it was cut', () => {
  const state: GithubSnippetState = {
    status: 'loaded',
    snippet: { code: 'x', startLine: 1, endLine: 200, truncated: true },
  }
  const { root } = render('https://github.com/acme/tools/blob/main/big.txt#L1-L5000', state)

  expect(root.querySelector('.github-snippet-file')?.textContent).toBe('big.txt · L1-L200')
  expect(root.querySelector('.github-snippet-note')?.textContent).toBe('First 200 lines only')
  // Numbered from 1: the style sheet's own counter is enough.
  expect(root.querySelector('.github-snippet pre')?.hasAttribute('style')).toBe(false)
})

test('hands the code to the highlighter with the language of the file extension', () => {
  const seen: [string, string][] = []
  const result = renderMarkdown(url, {
    labels,
    githubSnippet: () => loaded('let x'),
    highlight: (code, lang) => {
      seen.push([code, lang])
      return '<span class="line"><span style="color:#111111">let x</span></span>'
    },
  })

  expect(result.codeBlocks).toEqual([{ code: 'let x', lang: 'ts' }])
  expect(seen).toEqual([['let x', 'ts']])
  expect(result.html).toContain('<span style="color:#111111">let x</span>')
})

test('a file of unknown type stays plain and is not sent to the highlighter', () => {
  const result = renderMarkdown('https://github.com/acme/tools/blob/main/LICENSE#L1-L2', {
    labels,
    githubSnippet: () => loaded('MIT'),
  })

  expect(result.codeBlocks).toEqual([])
  expect(result.html).toContain('<span class="line">MIT</span>')
})

test('fetched code is only ever written as text', () => {
  const hostile =
    '</code></pre><img src=x onerror="alert(1)"><script>alert(2)</script>\n<a href="javascript:x">y</a>'
  const { root } = render(url, loaded(hostile))

  expect(root.querySelector('img, script, .github-snippet pre a')).toBeNull()
  expect(root.querySelector('.github-snippet code')?.textContent).toBe(hostile)
})

test('hostile parts of the link are escaped in the header', () => {
  const source = 'https://github.com/acme/tools/blob/main/%22%3E%3Cimg%20src=x%20onerror=alert(1)%3E.ts#L1'
  const { root } = render(source, loaded('x'))

  expect(root.querySelector('img')).toBeNull()
  expect(root.querySelector('.github-snippet-file')?.textContent).toBe(
    '"><img src=x onerror=alert(1)>.ts · L10-L11'
  )
  expect(root.querySelectorAll('.github-snippet figcaption a')).toHaveLength(1)
})

test('while loading, the link stays visible next to a message', () => {
  const { root } = render(url, pending)

  const figure = root.querySelector('.github-snippet.github-snippet-pending')
  expect(figure?.querySelector('a')?.getAttribute('href')).toBe(url)
  expect(figure?.querySelector('.github-snippet-file')?.textContent).toBe('main.ts · L10-L11')
  expect(figure?.querySelector('.github-snippet-note')?.textContent).toBe('Loading the code')
  expect(figure?.querySelector('pre, button')).toBeNull()
  expect(figure?.getAttribute('data-source-line')).toBe('1')
})

test.each([
  ['not_found', 'Not found'],
  ['too_large', 'Too large'],
  ['binary', 'Binary file'],
  ['network', 'Could not be loaded'],
  ['offline', 'Not available offline'],
] as const)('a %s failure keeps the link clickable with its message', (reason, message) => {
  const { root } = render(url, { status: 'failed', reason })

  const figure = root.querySelector('.github-snippet.github-snippet-failed')
  expect(figure?.querySelector('a')?.getAttribute('href')).toBe(url)
  expect(figure?.querySelector('a')?.getAttribute('target')).toBe('_blank')
  expect(figure?.querySelector('.github-snippet-note')?.textContent).toBe(message)
})

test('raw HTML imitating a snippet keeps none of the attributes the preview acts on', () => {
  const forged =
    '<figure class="code-block github-snippet" data-source-line="99" data-trust-tree="guess" style="position:fixed">' +
    '<figcaption><button data-action="copy-code">x</button></figcaption>' +
    '<pre style="counter-reset: code-line 41"><code>fake</code></pre></figure>'
  const { root } = render(`${forged}\n\n${url}`, loaded())

  const [fake, real] = [...root.querySelectorAll('figure')]
  expect(fake?.hasAttribute('data-source-line')).toBe(false)
  expect(fake?.hasAttribute('style')).toBe(false)
  expect(fake?.querySelector('button')?.hasAttribute('data-action')).toBe(false)
  expect(fake?.querySelector('pre')?.hasAttribute('style')).toBe(false)
  expect(real?.querySelector('button')?.getAttribute('data-action')).toBe('copy-code')
  expect(real?.querySelector('pre')?.getAttribute('style')).toContain('code-line 9')
})

test('several snippets keep their own source lines, and a footnote with one still renders', () => {
  const other = 'https://github.com/acme/tools/blob/main/b.py#L1'
  const { root, githubLinks } = render(`${url}\n\ntext[^1]\n\n${other}\n\n[^1]: ${url}`, loaded())

  const lines = [...root.querySelectorAll('.github-snippet')].map((figure) =>
    figure.getAttribute('data-source-line')
  )
  expect(lines.slice(0, 2)).toEqual(['1', '5'])
  expect(githubLinks.map((link: GithubPermalink) => link.path)).toContain('b.py')
})

test('with snippets turned off, a link alone in its paragraph stays a link and is not listed', () => {
  const result = renderMarkdown(url, { labels, githubSnippet: () => loaded(), githubSnippets: false })
  const root = document.createElement('div')
  root.innerHTML = result.html

  expect(root.querySelector('.github-snippet')).toBeNull()
  expect(root.querySelector('p > a')?.getAttribute('href')).toBe(url)
  expect(result.githubLinks).toEqual([])
})
