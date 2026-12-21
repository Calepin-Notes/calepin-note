import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { agentRulesSnippet } from '@calepin/shared'
import { testPlugins } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { onboardingRouter } from '@/test/onboarding'
import { useCopy } from '@/composables/useCopy'
import { useLibraryStore } from '@/stores/library'
import { useNotebooksStore } from '@/stores/notebooks'
import AgentRulesSection from './AgentRulesSection.vue'

let wrapper: VueWrapper | undefined

beforeEach(async () => {
  await startTestLibrary()
})
afterEach(async () => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
  await useLibraryStore().stop()
})

async function mountSection() {
  const router = await onboardingRouter('/')
  wrapper = mount(AgentRulesSection, {
    global: { plugins: [...testPlugins(), router] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

const snippet = (mounted: VueWrapper) => mounted.get('[data-testid="copyable-value"]').text()

test('shows nothing to copy while the library has no notebook', async () => {
  const section = await mountSection()

  expect(section.get('h2').text()).toBe('Project context for your agents')
  expect(section.find('[data-testid="copyable-value"]').exists()).toBe(false)
})

test('writes the rule for the first notebook, then for the one picked', async () => {
  const notebooks = useNotebooksStore()
  const site = await notebooks.create({ name: 'My website', parentId: null })
  const design = await notebooks.create({ name: 'Design', parentId: site.id })
  await eventually(() => expect(notebooks.all).toHaveLength(2))
  const section = await mountSection()

  const options = section.findAll('option').map((option) => option.text())
  expect(options).toEqual(['My website', 'My website / Design'])
  expect(snippet(section)).toBe(agentRulesSnippet({ notebook: 'My website' }))

  await section.get('select').setValue(design.id)

  expect(snippet(section)).toContain('- Notebook of this project: "Design".')
})

test('follows a renamed notebook and falls back when the chosen one is deleted', async () => {
  const notebooks = useNotebooksStore()
  const first = await notebooks.create({ name: 'Alpha', parentId: null })
  const second = await notebooks.create({ name: 'Beta', parentId: null })
  await eventually(() => expect(notebooks.all).toHaveLength(2))
  const section = await mountSection()
  await section.get('select').setValue(second.id)

  await notebooks.update(second.id, { name: 'Gamma' })
  await eventually(() => expect(snippet(section)).toContain('"Gamma"'))

  await notebooks.remove(second.id)
  await eventually(() => expect(snippet(section)).toContain('"Alpha"'))
  expect((section.get('select').element as HTMLSelectElement).value).toBe(first.id)
})

test('copies the rule and links to its guide', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  await useNotebooksStore().create({ name: 'My website', parentId: null })
  await eventually(() => expect(useNotebooksStore().all).toHaveLength(1))
  const section = await mountSection()

  await section.get('button[aria-label="Copy: Rule for the agent"]').trigger('click')

  expect(writeText).toHaveBeenCalledWith(agentRulesSnippet({ notebook: 'My website' }))
  await vi.waitFor(() => expect(useCopy().notice.value).toBe('rule'))
  expect(section.get('[data-testid="guide-link"]').attributes('href')).toBe('/help#guide-context')
})
