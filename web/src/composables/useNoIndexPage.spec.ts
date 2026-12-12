import { afterEach, beforeEach, expect, test } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useNoIndexPage } from './useNoIndexPage'

function robots(): string[] {
  return [...document.head.querySelectorAll('meta[name="robots"]')].map(
    (meta) => meta.getAttribute('content') ?? ''
  )
}

beforeEach(() => {
  document.title = 'App'
})
afterEach(() => {
  for (const meta of document.head.querySelectorAll('meta[name="robots"]')) meta.remove()
})

test('asks search engines not to index the page while it is shown', () => {
  const scope = effectScope()

  scope.run(() => useNoIndexPage(ref(null)))
  const during = robots()
  scope.stop()

  expect(during).toEqual(['noindex, nofollow'])
  expect(robots()).toEqual([])
})

test('names the document after the title and follows its changes', async () => {
  const scope = effectScope()
  const title = ref<string | null>(null)

  scope.run(() => useNoIndexPage(title))
  const before = document.title
  title.value = 'Shared plan'
  await nextTick()

  expect(before).toBe('App')
  expect(document.title).toBe('Shared plan')
  scope.stop()
})

test('puts the title of the app back when the page is left', async () => {
  const scope = effectScope()
  scope.run(() => useNoIndexPage(ref<string | null>('Shared plan')))

  scope.stop()

  expect(document.title).toBe('App')
})
