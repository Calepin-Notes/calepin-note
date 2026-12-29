import { expect, test } from 'vitest'

const components = Object.keys(import.meta.glob('../../components/base/*.vue')).map(
  (path) => path.split('/').at(-1)?.replace('.vue', '') ?? ''
)
const pages = Object.values(
  import.meta.glob<string>('./*.vue', { query: '?raw', import: 'default', eager: true })
).join('\n')

test('the catalogue shows every base component', () => {
  const missing = components.filter((name) => !new RegExp(`<${name}\\b`).test(pages))

  expect(components.length).toBeGreaterThan(20)
  expect(missing).toEqual([])
})
