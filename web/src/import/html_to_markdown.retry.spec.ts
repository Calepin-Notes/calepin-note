import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.doUnmock('turndown')
  vi.resetModules()
})

test('tries to load the converter again after a failed load', async () => {
  vi.resetModules()
  vi.doMock('turndown', () => {
    throw new Error('offline')
  })
  const { htmlToMarkdown } = await import('./html_to_markdown')
  const root = document.createElement('div')
  root.innerHTML = '<p>Hello <strong>you</strong></p>'
  await expect(htmlToMarkdown(root)).rejects.toThrow()

  vi.doUnmock('turndown')

  await expect(htmlToMarkdown(root)).resolves.toBe('Hello **you**')
})
