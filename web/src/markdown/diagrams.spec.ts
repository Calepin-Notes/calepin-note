// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns.
import { expect, test, vi } from 'vitest'
import { darkColors, graphiteDarkColors, lightColors } from '@calepin/shared'
import { cachedDiagram, mermaidConfig, renderDiagram } from './diagrams'

const render = vi.fn(async (id: string) => ({
  svg: `<svg id="${id}"><style>#${id} .node{fill:red}</style>\n<g class="node"></g></svg>`,
}))

const initialize = vi.hoisted(() => vi.fn())

vi.mock('mermaid', () => ({ default: { initialize, render: (id: string) => render(id) } }))

test('renders a diagram once, then serves it from the cache', async () => {
  const svg = await renderDiagram('graph TD\n  A --> B')
  expect(svg).toContain('<g class="node">')
  expect(render).toHaveBeenCalledTimes(1)

  expect(cachedDiagram('graph TD\n  A --> B')).not.toBeNull()
  await renderDiagram('graph TD\n  A --> B')
  expect(render).toHaveBeenCalledTimes(1)
})

test('gives each copy of a cached diagram its own id, styles included', async () => {
  const first = await renderDiagram('graph LR\n  C --> D')
  const second = cachedDiagram('graph LR\n  C --> D') ?? ''

  const idOf = (svg: string) => /<svg id="([^"]+)"/.exec(svg)?.[1]
  expect(idOf(second)).not.toBe(idOf(first))
  expect(second).toContain(`#${idOf(second)} .node`)
  expect(second).not.toContain(`${idOf(first)}`)
})

test('knows nothing of a diagram never drawn', () => {
  expect(cachedDiagram('graph TD\n  X')).toBeNull()
})

test('draws a diagram again for another theme, initialized with its colors', async () => {
  const source = 'graph TD\n  T --> U'
  await renderDiagram(source)
  const callsBefore = render.mock.calls.length

  await renderDiagram(source, 'dark')

  expect(render.mock.calls.length).toBe(callsBefore + 1)
  expect(initialize).toHaveBeenLastCalledWith(mermaidConfig('dark'))
  expect(cachedDiagram(source, 'dark')).not.toBeNull()
  expect(cachedDiagram(source, 'light')).not.toBeNull()
})

test('keeps the light theme for a diagram drawn without a theme (exports)', async () => {
  await renderDiagram('graph TD\n  V --> W')

  expect(cachedDiagram('graph TD\n  V --> W', 'dark')).toBeNull()
})

test('takes the Mermaid colors from the theme tokens', () => {
  expect(mermaidConfig('light').themeVariables).toMatchObject({
    primaryColor: lightColors['surface-muted'],
    primaryTextColor: lightColors.ink,
    darkMode: false,
  })
  expect(mermaidConfig('dark').themeVariables).toMatchObject({
    primaryColor: darkColors['surface-muted'],
    primaryTextColor: darkColors.ink,
    darkMode: true,
  })
  expect(mermaidConfig('dark').securityLevel).toBe('strict')
})

test('draws Graphite diagrams in its own colors, dark when the theme is', () => {
  expect(mermaidConfig('graphite-dark').themeVariables).toMatchObject({
    primaryColor: graphiteDarkColors['surface-muted'],
    darkMode: true,
  })
  expect(mermaidConfig('graphite-light').themeVariables?.darkMode).toBe(false)
})

test('draws two diagrams of different themes at once, each with its own theme', async () => {
  // The theme Mermaid is configured with, read when the drawing starts and when it ends.
  const darkNow = () => initialize.mock.lastCall?.[0]?.themeVariables?.darkMode === true
  const drawing = async (id: string) => {
    const atStart = darkNow()
    await new Promise((resolve) => setTimeout(resolve, 5))
    return { svg: `<svg id="${id}"><g data-dark="${atStart}-${darkNow()}"></g></svg>` }
  }
  render.mockImplementationOnce(drawing).mockImplementationOnce(drawing)

  const [light, dark] = await Promise.all([
    renderDiagram('graph TD\n  L --> M', 'light'),
    renderDiagram('graph TD\n  N --> O', 'dark'),
  ])

  expect(light).toContain('data-dark="false-false"')
  expect(dark).toContain('data-dark="true-true"')
  expect(cachedDiagram('graph TD\n  L --> M', 'light')).toContain('data-dark="false-false"')
})
