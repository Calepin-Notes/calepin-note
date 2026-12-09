import { expect, test, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import type { SearchPattern } from '@/helpers/text_search'
import { usePreviewSearch } from './usePreviewSearch'

const word = (text: string): SearchPattern => ({ text, mode: 'word' })

/** Stand-in for the CSS Custom Highlight API, missing from jsdom. */
class FakeHighlight extends Set<Range> {
  constructor(...ranges: Range[]) {
    super(ranges)
  }
}

async function settle() {
  await nextTick()
  await nextTick()
  await nextTick()
}

test('counts matches in text and code, and steps through them', async () => {
  const root = document.createElement('div')
  root.innerHTML = '<p>Alpha beta</p><pre><code>const alpha = 1</code></pre>'
  document.body.append(root)
  const scope = effectScope()
  const search = scope.run(() => usePreviewSearch(ref(root), ref('')))
  if (!search) throw new Error('no scope')

  search.open.value = true
  search.query.value = 'alpha'
  await settle()
  expect(search.count.value).toBe(2)
  expect(search.current.value).toBe(0)

  search.next()
  expect(search.current.value).toBe(1)
  search.next()
  expect(search.current.value).toBe(0)
  search.previous()
  expect(search.current.value).toBe(1)

  scope.stop()
  root.remove()
})

test('finds nothing while closed or for an empty query', async () => {
  const root = document.createElement('div')
  root.textContent = 'text'
  const scope = effectScope()
  const search = scope.run(() => usePreviewSearch(ref(root), ref('')))
  if (!search) throw new Error('no scope')

  search.query.value = 'text'
  await settle()
  expect(search.count.value).toBe(0)

  search.open.value = true
  search.query.value = ''
  await settle()
  expect(search.count.value).toBe(0)
  expect(search.current.value).toBe(-1)

  search.close()
  expect(search.open.value).toBe(false)
  scope.stop()
})

test('skips the hidden MathML copy of formulas', async () => {
  const root = document.createElement('div')
  root.innerHTML =
    '<span class="katex"><span class="katex-mathml">x</span><span class="katex-html">x</span></span>'
  const scope = effectScope()
  const search = scope.run(() => usePreviewSearch(ref(root), ref('')))
  if (!search) throw new Error('no scope')

  search.open.value = true
  search.query.value = 'x'
  await settle()

  expect(search.count.value).toBe(1)
  scope.stop()
})

test('keeps the scroll position when the note is edited during a search', async () => {
  const root = document.createElement('div')
  root.innerHTML = '<p>one</p>'
  const html = ref('a')
  const scope = effectScope()
  const search = scope.run(() => usePreviewSearch(ref(root), html))
  if (!search) throw new Error('no scope')
  search.open.value = true
  search.query.value = 'one'
  await settle()
  const scrolled = vi.fn()
  HTMLElement.prototype.scrollIntoView = scrolled

  root.innerHTML = '<p>one</p><p>one</p>'
  html.value = 'b'
  await settle()

  expect(search.count.value).toBe(2)
  expect(scrolled).not.toHaveBeenCalled()
  scope.stop()
})

test('opens the find field on the first term of the list search', async () => {
  const root = document.createElement('div')
  root.innerHTML = '<p>alpha beta alpha</p>'
  const scope = effectScope()
  const search = scope.run(() => usePreviewSearch(ref(root), ref(''), ref([word('alpha'), word('beta')])))
  if (!search) throw new Error('no scope')

  search.open.value = true
  await settle()

  expect(search.query.value).toBe('alpha')
  expect(search.count.value).toBe(2)
  scope.stop()
})

test('keeps what the user typed in the find field', async () => {
  const root = document.createElement('div')
  const scope = effectScope()
  const search = scope.run(() => usePreviewSearch(ref(root), ref(''), ref([word('alpha')])))
  if (!search) throw new Error('no scope')

  search.query.value = 'mine'
  search.open.value = true
  await settle()

  expect(search.query.value).toBe('mine')
  scope.stop()
})

test("never clears or deletes another preview's search marks", async () => {
  const registry = new Map<string, { size: number }>()
  vi.stubGlobal('CSS', { highlights: registry })
  vi.stubGlobal('Highlight', FakeHighlight)
  const noteRoot = document.createElement('div')
  noteRoot.innerHTML = '<p>launch day</p>'
  const notePreview = effectScope()
  notePreview.run(() => usePreviewSearch(ref(noteRoot), ref(''), ref([word('launch')])))
  await settle()
  const pickerPreview = effectScope()
  pickerPreview.run(() => usePreviewSearch(ref(document.createElement('div')), ref('')))
  await settle()
  expect(registry.get('note-search')?.size).toBe(1)

  pickerPreview.stop()

  expect(registry.get('note-search')?.size).toBe(1)
  notePreview.stop()
  vi.unstubAllGlobals()
})

test('marks the list search terms as whole words', async () => {
  const registry = new Map<string, { size: number }>()
  vi.stubGlobal('CSS', { highlights: registry })
  vi.stubGlobal('Highlight', FakeHighlight)
  const root = document.createElement('div')
  root.innerHTML = '<p>cat concat</p>'
  const scope = effectScope()

  scope.run(() => usePreviewSearch(ref(root), ref(''), ref([word('cat')])))
  await settle()

  expect(registry.get('note-search')?.size).toBe(1)
  scope.stop()
  vi.unstubAllGlobals()
})
