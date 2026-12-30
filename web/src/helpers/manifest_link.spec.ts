import { expect, test } from 'vitest'
import { linkManifest } from './manifest_link'

function pageWith(head: string): Document {
  return new DOMParser().parseFromString(`<head>${head}</head>`, 'text/html')
}
const href = (page: Document) => page.querySelector('link[rel="manifest"]')?.getAttribute('href')

test('links the manifest of the language, and back', () => {
  const page = pageWith('<link rel="manifest" href="/manifest.webmanifest">')

  linkManifest(page, 'fr')
  expect(href(page)).toBe('/manifest.fr.webmanifest')
  linkManifest(page, 'en')

  expect(href(page)).toBe('/manifest.webmanifest')
})

test('adds no manifest to a page without one', () => {
  const page = pageWith('')

  linkManifest(page, 'fr')

  expect(href(page)).toBeUndefined()
})
