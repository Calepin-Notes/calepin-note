import { afterEach, expect, test, vi } from 'vitest'
import { externalLinkOf, openExternalLinksWith } from './external_links'

const APP = 'tauri://localhost'

afterEach(() => {
  document.body.innerHTML = ''
})

function click(html: string, selector: string): MouseEvent {
  document.body.innerHTML = html
  const event = new MouseEvent('click', { bubbles: true, cancelable: true })
  document.querySelector(selector)?.dispatchEvent(event)
  return event
}

function clicked(html: string, selector = 'a'): string | null {
  let found: string | null = null
  const listener = (event: MouseEvent) => {
    found = externalLinkOf(event, APP)
  }
  document.addEventListener('click', listener)
  click(html, selector)
  document.removeEventListener('click', listener)
  return found
}

test('finds an http or https link to another origin', () => {
  expect(clicked('<a href="https://example.test/page?q=1">x</a>')).toBe('https://example.test/page?q=1')
  expect(clicked('<a href="http://example.test/">x</a>')).toBe('http://example.test/')
})

test('finds the link around the clicked element', () => {
  expect(clicked('<a href="https://example.test/"><b>x</b></a>', 'b')).toBe('https://example.test/')
})

test('leaves in-app links, anchors, downloads and other schemes alone', () => {
  expect(clicked(`<a href="${APP}/notes/1">x</a>`)).toBeNull()
  expect(clicked('<a href="#title">x</a>')).toBeNull()
  expect(clicked('<a href="https://example.test/file" download>x</a>')).toBeNull()
  expect(clicked('<a href="mailto:someone@example.test">x</a>')).toBeNull()
  expect(clicked('<a href="blob:https://example.test/1">x</a>')).toBeNull()
  expect(clicked('<button>x</button>', 'button')).toBeNull()
})

test('opens an external link outside the app instead of following it', () => {
  const open = vi.fn(() => Promise.resolve())
  const stop = openExternalLinksWith(open, document, APP)

  const event = click('<a href="https://example.test/">x</a>', 'a')
  stop()

  expect(open).toHaveBeenCalledWith('https://example.test/')
  expect(event.defaultPrevented).toBe(true)
})

test('lets an in-app link through', () => {
  const open = vi.fn(() => Promise.resolve())
  const stop = openExternalLinksWith(open, document, APP)

  const event = click(`<a href="${APP}/notes/1">x</a>`, 'a')
  stop()

  expect(open).not.toHaveBeenCalled()
  expect(event.defaultPrevented).toBe(false)
})

test('stops listening once stopped', () => {
  const open = vi.fn(() => Promise.resolve())
  openExternalLinksWith(open, document, APP)()

  click('<a href="https://example.test/">x</a>', 'a')

  expect(open).not.toHaveBeenCalled()
})

test('survives a browser that cannot be opened', () => {
  const open = vi.fn(() => Promise.reject(new Error('no browser')))
  const stop = openExternalLinksWith(open, document, APP)

  expect(() => click('<a href="https://example.test/">x</a>', 'a')).not.toThrow()
  stop()
})
