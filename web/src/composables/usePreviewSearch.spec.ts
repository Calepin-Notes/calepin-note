import { expect, test, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { usePreviewSearch } from './usePreviewSearch'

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
  const search = scope.run(() => usePreviewSearch(ref(root), ref(''), ref(['alpha', 'beta'])))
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
  const search = scope.run(() => usePreviewSearch(ref(root), ref(''), ref(['alpha'])))
  if (!search) throw new Error('no scope')

  search.query.value = 'mine'
  search.open.value = true
  await settle()

  expect(search.query.value).toBe('mine')
  scope.stop()
})

test('a phrase cut by formatting is one step of the search', async () => {
  const root = document.createElement('div')
  root.innerHTML = '<p>launch <strong>party</strong> then launch party</p><p>launch</p><p>party</p>'
  const scope = effectScope()
  const search = scope.run(() => usePreviewSearch(ref(root), ref('')))
  if (!search) throw new Error('no scope')
  const scrolled = vi.fn()
  HTMLElement.prototype.scrollIntoView = scrolled

  search.open.value = true
  search.query.value = 'launch party'
  await settle()

  expect(search.count.value).toBe(2)
  expect(search.current.value).toBe(0)
  expect(scrolled.mock.contexts.at(-1)).toBe(root.querySelector('p'))
  search.next()
  expect(search.current.value).toBe(1)
  search.next()
  expect(search.current.value).toBe(0)
  scope.stop()
})
