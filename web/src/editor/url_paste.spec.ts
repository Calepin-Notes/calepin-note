import { afterEach, expect, test, vi } from 'vitest'
import { history, redo, undo } from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { editorLabelsFacet, type EditorLabels } from './facets'
import { markdownSupport } from './markdown_support'
import { urlPaste, urlTitlesExtension, type UrlTitleFetcher } from './url_paste'
import { pastedLinks } from './url_paste_links'
import { isLiteralContext, urlPasteTarget } from './url_paste_target'

const url = 'https://example.test/page'
const labels = {
  urlPaste: {
    label: 'Link format',
    titled: 'Link with title',
    bare: 'Address only',
    autolink: 'In angle brackets',
  },
} as EditorLabels

let view: EditorView | null = null
afterEach(() => {
  view?.destroy()
  view = null
  document.body.innerHTML = ''
})

interface Deferred {
  fetcher: ReturnType<typeof vi.fn<UrlTitleFetcher>>
  resolve: (title: string | null) => Promise<void>
  reject: () => Promise<void>
}

/** A title lookup answered by the test. */
function deferred(): Deferred {
  let settle: { resolve: (title: string | null) => void; reject: (error: Error) => void } | null = null
  const fetcher = vi.fn<UrlTitleFetcher>(
    () => new Promise<string | null>((resolve, reject) => (settle = { resolve, reject }))
  )
  const flush = () => new Promise<void>((done) => setTimeout(done, 0))
  return {
    fetcher,
    resolve: (title) => (settle?.resolve(title), flush()),
    reject: () => (settle?.reject(new Error('boom')), flush()),
  }
}

interface EditorSetup {
  fetcher?: UrlTitleFetcher | null
  readOnly?: boolean
  cursor?: number
}

function editor(doc: string, setup: EditorSetup = {}): EditorView {
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: { anchor: setup.cursor ?? doc.length },
      extensions: [
        markdownSupport(),
        history(),
        urlPaste(),
        urlTitlesExtension(setup.fetcher),
        editorLabelsFacet.of(labels),
        EditorState.readOnly.of(setup.readOnly ?? false),
      ],
    }),
  })
  return view
}

/** Sends a paste; true when it was taken as a link (false: left to CodeMirror's own paste). */
function paste(target: EditorView, text: string): boolean {
  const tracked = pastedLinks(target.state).length
  const event = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clipboardData', {
    value: { files: [], types: ['text/plain'], getData: () => text },
  })
  target.contentDOM.dispatchEvent(event)
  return pastedLinks(target.state).length > tracked
}

const text = (target: EditorView) => target.state.doc.toString()
const choice = () => document.querySelector<HTMLElement>('[data-testid="url-paste"]')
const button = (format: string) =>
  document.querySelector<HTMLButtonElement>(`[data-testid="url-paste"] button[data-format="${format}"]`)

function type(target: EditorView, insert: string, at = target.state.selection.main.head): void {
  target.dispatch({
    changes: { from: at, insert },
    selection: { anchor: at + insert.length },
    userEvent: 'input.type',
  })
}

test('writes the address at once and asks for its title', () => {
  const { fetcher } = deferred()
  const target = editor('see ', { fetcher })

  expect(paste(target, ` ${url}\n`)).toBe(true)

  expect(text(target)).toBe(`see ${url}`)
  expect(target.state.selection.main.head).toBe(text(target).length)
  expect(fetcher).toHaveBeenCalledExactlyOnceWith(url)
})

test('turns the address into a titled link when the title arrives', async () => {
  const lookup = deferred()
  const target = editor('see ', { fetcher: lookup.fetcher })
  paste(target, url)

  await lookup.resolve('Example  [Domain]\n')

  expect(text(target)).toBe(`see [Example \\[Domain\\]](${url})`)
  expect(target.state.selection.main.head).toBe(text(target).length)
})

test('keeps the text typed after the address while the title was awaited', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)
  type(target, ' is nice')
  type(target, 'Read ', 0)

  await lookup.resolve('Example')

  expect(text(target)).toBe(`Read [Example](${url}) is nice`)
  expect(target.state.selection.main.head).toBe(5)
})

test('changes nothing when the address was edited meanwhile', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)
  target.dispatch({ changes: { from: 8, to: 15, insert: 'other' } })

  await lookup.resolve('Example')

  expect(text(target)).toBe('https://other.test/page')
  expect(pastedLinks(target.state)).toEqual([])
})

test('changes nothing when the address was extended or deleted meanwhile', async () => {
  const extended = deferred()
  const first = editor('', { fetcher: extended.fetcher })
  paste(first, url)
  type(first, '/more')
  await extended.resolve('Example')
  expect(text(first)).toBe(`${url}/more`)
  first.destroy()

  const deleted = deferred()
  const second = editor('', { fetcher: deleted.fetcher })
  paste(second, url)
  second.dispatch({ changes: { from: 0, to: url.length } })
  await deleted.resolve('Example')
  expect(text(second)).toBe('')
})

test('keeps the bare address without a title or when the lookup fails', async () => {
  const empty = deferred()
  const first = editor('', { fetcher: empty.fetcher })
  paste(first, url)
  await empty.resolve(null)
  expect(text(first)).toBe(url)
  first.destroy()

  const blank = deferred()
  const second = editor('', { fetcher: blank.fetcher })
  paste(second, url)
  await blank.resolve('  \n ')
  expect(text(second)).toBe(url)
  second.destroy()

  const failing = deferred()
  const third = editor('', { fetcher: failing.fetcher })
  paste(third, url)
  await failing.reject()
  expect(text(third)).toBe(url)
})

test('leaves the paste alone and asks nothing when the setting is off', () => {
  const target = editor('', { fetcher: null })

  expect(paste(target, url)).toBe(false)

  expect(text(target)).toBe(url)
  expect(choice()).toBeNull()
})

test('leaves alone what is not one web address, a selection and a read-only note', () => {
  const { fetcher } = deferred()
  const target = editor('word', { fetcher })

  expect(paste(target, 'plain text')).toBe(false)
  expect(paste(target, `${url} https://b.test`)).toBe(false)
  expect(paste(target, 'mailto:a@example.test')).toBe(false)
  expect(paste(target, `https://example.test/${'a'.repeat(2100)}`)).toBe(false)
  target.dispatch({ selection: { anchor: 0, head: 4 } })
  expect(paste(target, url)).toBe(false)
  expect(paste(editor('', { fetcher, readOnly: true }), url)).toBe(false)
  expect(fetcher).not.toHaveBeenCalled()
})

test.each([
  ['a fenced code block', '```\n\n```', 4],
  ['an unclosed code block', '```sh\ncurl ', 11],
  ['inline code', 'run `curl ` now', 10],
  ['the text of a link', '[see  here](https://a.test)', 5],
  ['the destination of a link', '[docs]()', 7],
  ['the destination of an image', '![alt]()', 7],
  ['an autolink being written', 'see <', 5],
  ['a link reference', '[ref]: ', 7],
  ['an HTML attribute', '<a href="">x</a>', 9],
])('leaves a paste inside %s alone', (_name, doc, cursor) => {
  const { fetcher } = deferred()
  const target = editor(doc, { fetcher, cursor })

  expect(paste(target, url)).toBe(false)
  expect(text(target)).toBe(doc.slice(0, cursor) + url + doc.slice(cursor))
  expect(choice()).toBeNull()
  expect(fetcher).not.toHaveBeenCalled()
})

test('takes a paste next to code or a link, outside them', () => {
  const { fetcher } = deferred()

  expect(urlPasteTarget(editor('run `x` ', { fetcher }).state, url)).toBe(url)
  expect(urlPasteTarget(editor('`x`', { fetcher }).state, url)).toBe(url)
  expect(urlPasteTarget(editor('[a](https://a.test) ', { fetcher }).state, url)).toBe(url)
  expect(isLiteralContext(editor('```\ncode\n```\n\ntext ').state, 18)).toBe(false)
})

test('leaves a GitHub permalink alone on its line as pasted, without a lookup', () => {
  const permalink = 'https://github.com/acme/tools/blob/main/src/a.ts#L2-L3'
  const { fetcher } = deferred()

  expect(paste(editor('text\n\n', { fetcher }), permalink)).toBe(false)
  expect(paste(editor('- ', { fetcher }), permalink)).toBe(false)
  expect(fetcher).not.toHaveBeenCalled()

  expect(paste(editor('see ', { fetcher }), permalink)).toBe(true)
  expect(fetcher).toHaveBeenCalledExactlyOnceWith(permalink)
})

test('offers the formats next to the pasted address, titled by default', () => {
  const target = editor('', { fetcher: deferred().fetcher })

  paste(target, url)

  expect(choice()?.getAttribute('role')).toBe('group')
  expect(choice()?.getAttribute('aria-label')).toBe('Link format')
  expect([...(choice()?.querySelectorAll('button') ?? [])].map((item) => item.textContent)).toEqual([
    'Link with title',
    'Address only',
    'In angle brackets',
  ])
  expect(button('titled')?.getAttribute('aria-pressed')).toBe('true')
  expect(button('bare')?.getAttribute('aria-pressed')).toBe('false')
})

test('choosing the address only keeps it bare when the title arrives', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)

  button('bare')?.click()
  await lookup.resolve('Example')

  expect(choice()).toBeNull()
  expect(text(target)).toBe(url)
  expect(pastedLinks(target.state)).toEqual([])
})

test('choosing the autolink wraps the address in angle brackets', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)

  button('autolink')?.click()
  await lookup.resolve('Example')

  expect(text(target)).toBe(`<${url}>`)
  expect(target.state.selection.main.head).toBe(url.length + 2)
})

test('the choice stays after the title arrived and switches between the formats', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)
  await lookup.resolve('Example')
  expect(button('titled')?.getAttribute('aria-pressed')).toBe('true')

  button('bare')?.click()

  expect(text(target)).toBe(url)
  expect(choice()).toBeNull()
})

test('without a title, the titled format is no longer offered', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)

  await lookup.resolve(null)

  expect(button('titled')?.disabled).toBe(true)
  expect(button('bare')?.getAttribute('aria-pressed')).toBe('true')
  expect(text(target)).toBe(url)
})

test('typing or moving the cursor dismisses the choice and keeps the titled default', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)

  type(target, ' ')
  expect(choice()).toBeNull()
  await lookup.resolve('Example')

  expect(text(target)).toBe(`[Example](${url}) `)
  expect(choice()).toBeNull()
})

test('Escape dismisses the choice and keeps the titled default', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)

  target.contentDOM.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  )
  expect(choice()).toBeNull()
  await lookup.resolve('Example')

  expect(text(target)).toBe(`[Example](${url})`)
})

test('Alt+F10 moves the keyboard into the choice; arrows move, Escape goes back to the text', () => {
  const target = editor('', { fetcher: deferred().fetcher })
  target.focus()
  paste(target, url)

  const key = new KeyboardEvent('keydown', { key: 'F10', altKey: true, bubbles: true, cancelable: true })
  target.contentDOM.dispatchEvent(key)
  expect(key.defaultPrevented).toBe(true)
  expect(document.activeElement).toBe(button('titled'))

  button('titled')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  expect(document.activeElement).toBe(button('bare'))

  button('bare')?.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  )
  expect(choice()).toBeNull()
  expect(target.hasFocus).toBe(true)
})

test('Alt+F10 and Escape are left to others when no choice is open', () => {
  const target = editor('text', { fetcher: deferred().fetcher })

  const key = new KeyboardEvent('keydown', { key: 'F10', altKey: true, bubbles: true, cancelable: true })
  target.contentDOM.dispatchEvent(key)

  expect(key.defaultPrevented).toBe(false)
})

test('the keyboard stays in the choice when the title arrives', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)
  button('bare')?.focus()

  await lookup.resolve('Example')

  expect(document.activeElement).toBe(button('titled'))
  expect(text(target)).toBe(`[Example](${url})`)
})

test('one undo gives the bare address back, a second removes the paste, never half a link', async () => {
  const lookup = deferred()
  const target = editor('see ', { fetcher: lookup.fetcher })
  paste(target, url)
  await lookup.resolve('Example')

  undo(target)
  expect(text(target)).toBe(`see ${url}`)
  undo(target)
  expect(text(target)).toBe('see ')
  redo(target)
  redo(target)
  expect(text(target)).toBe(`see [Example](${url})`)
})

test('undoing the paste before the title arrives leaves nothing to rewrite', async () => {
  const lookup = deferred()
  const target = editor('see ', { fetcher: lookup.fetcher })
  paste(target, url)

  undo(target)
  await lookup.resolve('Example')

  expect(text(target)).toBe('see ')
})

test('two addresses pasted in a row each get their own title', async () => {
  const first = deferred()
  const second = deferred()
  const fetcher = vi.fn<UrlTitleFetcher>((asked) =>
    asked === url ? first.fetcher(asked) : second.fetcher(asked)
  )
  const target = editor('', { fetcher })
  paste(target, url)
  type(target, ' ')
  paste(target, 'https://other.test')

  await second.resolve('Other')
  await first.resolve('Example')

  expect(text(target)).toBe(`[Example](${url}) [Other](https://other.test)`)
})

test('protects a destination with parentheses', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, 'https://example.test/a_(b)')

  await lookup.resolve('Example')

  expect(text(target)).toBe('[Example](<https://example.test/a_(b)>)')
})

test('a title arriving after the note was replaced changes nothing', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)
  target.setState(EditorState.create({ doc: url, extensions: [urlPaste()] }))

  await lookup.resolve('Example')

  expect(text(target)).toBe(url)
})

test('a query typed after the address while the title was awaited keeps it bare', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)
  type(target, '?')
  type(target, 'id=3')

  await lookup.resolve('Example')

  expect(text(target)).toBe(`${url}?id=3`)
  expect(pastedLinks(target.state)).toEqual([])
  expect(choice()).toBeNull()
})

test('a dot followed by more of the address keeps it bare, a dot ending the sentence does not', async () => {
  const extended = deferred()
  const first = editor('', { fetcher: extended.fetcher })
  paste(first, url)
  type(first, '.html')
  await extended.resolve('Example')
  expect(text(first)).toBe(`${url}.html`)
  first.destroy()

  const ended = deferred()
  const second = editor('', { fetcher: ended.fetcher })
  paste(second, url)
  type(second, '. Next')
  await ended.resolve('Example')
  expect(text(second)).toBe(`[Example](${url}). Next`)
})

test('an exclamation mark or a closing bracket typed before the address keeps it bare', async () => {
  const image = deferred()
  const first = editor('', { fetcher: image.fetcher })
  paste(first, url)
  type(first, '!', 0)
  await image.resolve('Example')
  expect(text(first)).toBe(`!${url}`)
  expect(pastedLinks(first.state)).toEqual([])
  first.destroy()

  const reference = deferred()
  const second = editor('', { fetcher: reference.fetcher })
  paste(second, url)
  type(second, '[a]', 0)
  await reference.resolve('Example')
  expect(text(second)).toBe(`[a]${url}`)
})

test('an address put between parentheses while the title was awaited still gets its title', async () => {
  const lookup = deferred()
  const target = editor('', { fetcher: lookup.fetcher })
  paste(target, url)
  type(target, ')')
  type(target, '(see ', 0)

  await lookup.resolve('Example')

  expect(text(target)).toBe(`(see [Example](${url}))`)
})

test('the title of a page with a pipe does not break the table row it is pasted in', async () => {
  const lookup = deferred()
  const target = editor('| a |\n| - |\n|  |', { fetcher: lookup.fetcher, cursor: 14 })
  paste(target, url)

  await lookup.resolve('Docs | Example')

  expect(text(target)).toBe(`| a |\n| - |\n| [Docs \\| Example](${url}) |`)
})

test.each([
  [')', '(see ', ').', '(see [Example](URL)).'],
  ['»', '« see ', ' ».', '« see [Example](URL) ».'],
  ['a quote', '(say: ', '"),', '(say: [Example](URL)"),'],
  ['an ellipsis', '', '...', '[Example](URL)...'],
])(
  'closing characters in a row, starting with %s, still let the title in',
  async (_name, before, after, written) => {
    const lookup = deferred()
    const target = editor(before, { fetcher: lookup.fetcher })
    paste(target, url)
    for (const char of after) type(target, char)

    await lookup.resolve('Example')

    expect(text(target)).toBe(written.replace('URL', url))
  }
)

test('an address made into the label of a reference stays bare', async () => {
  const lookup = deferred()
  const target = editor('[', { fetcher: lookup.fetcher })
  paste(target, url)
  for (const char of ']: x') type(target, char)

  await lookup.resolve('Example')

  expect(text(target)).toBe(`[${url}]: x`)
})

const oneTime = 'https://example.test/sign-in?token=abc'
const offered = () => [...(choice()?.querySelectorAll('button') ?? [])].map((item) => item.dataset.format)

test('an address with a query string is never looked up: bare, or between angle brackets', () => {
  const { fetcher } = deferred()
  const target = editor('see ', { fetcher })

  expect(paste(target, oneTime)).toBe(true)

  expect(text(target)).toBe(`see ${oneTime}`)
  expect(offered()).toEqual(['bare', 'autolink'])
  expect(button('bare')?.getAttribute('aria-pressed')).toBe('true')

  button('autolink')?.click()

  expect(text(target)).toBe(`see <${oneTime}>`)
  expect(choice()).toBeNull()
  expect(pastedLinks(target.state)).toEqual([])
  expect(fetcher).not.toHaveBeenCalled()
})

test('typing on after an address with a query string leaves it bare and untracked', () => {
  const { fetcher } = deferred()
  const target = editor('', { fetcher })
  paste(target, oneTime)

  type(target, ' and')

  expect(text(target)).toBe(`${oneTime} and`)
  expect(choice()).toBeNull()
  expect(pastedLinks(target.state)).toEqual([])
  expect(fetcher).not.toHaveBeenCalled()
})

test('an address with a query string is left alone too when the setting is off', () => {
  const target = editor('', { fetcher: null })

  expect(paste(target, oneTime)).toBe(false)
  expect(choice()).toBeNull()
})
