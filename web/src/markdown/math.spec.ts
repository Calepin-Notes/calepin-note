// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'

vi.mock('@/helpers/load_with_retry', () => ({ loadWithRetry: vi.fn((load: () => unknown) => load()) }))

/** A fresh copy of the module: KaTeX not loaded yet. */
async function freshMath() {
  vi.resetModules()
  return import('./math')
}

beforeEach(() => vi.resetModules())

test('shows the source as code until KaTeX is loaded', async () => {
  const { renderMath } = await freshMath()

  expect(renderMath('x < 1', false, {})).toBe('<code class="math-pending">x &lt; 1</code>')
})

test('renders inline math with KaTeX once loaded', async () => {
  const { loadMath, renderMath } = await freshMath()

  await loadMath()

  const html = renderMath('x^2', false, {})
  expect(html).toContain('class="katex"')
  expect(html).toContain('<math')
})

test('wraps display math in a block', async () => {
  const { loadMath, renderMath } = await freshMath()
  await loadMath()

  expect(renderMath('E = mc^2', true, {})).toMatch(/^<p class='katex-block'><span class="katex-display">/)
})

test('keeps macros defined by a formula for the next ones of the same render', async () => {
  const { loadMath, renderMath } = await freshMath()
  await loadMath()
  const macros: Record<string, string> = {}

  renderMath('\\gdef\\twice#1{2#1}', false, macros)

  expect(renderMath('\\twice{x}', false, macros)).not.toContain('katex-error')
  expect(Object.keys(macros)).toContain('\\twice')
})

test('loads KaTeX once', async () => {
  const { loadMath } = await freshMath()

  expect(loadMath()).toBe(loadMath())
})

test('asks for KaTeX again after a loading that failed', async () => {
  const { loadMath, renderMath } = await freshMath()
  const { loadWithRetry } = await import('@/helpers/load_with_retry')
  vi.mocked(loadWithRetry).mockRejectedValueOnce(new TypeError('No file'))

  await expect(loadMath()).rejects.toThrow('No file')
  await loadMath()

  expect(renderMath('x^2', false, {})).toContain('class="katex"')
})
