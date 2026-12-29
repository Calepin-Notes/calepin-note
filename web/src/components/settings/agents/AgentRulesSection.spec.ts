import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { agentRulesSnippet } from '@calepin/shared'
import { testPlugins } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { onboardingRouter } from '@/test/onboarding'
import { noticeOf } from '@/test/notices'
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

  const options = section
    .get('select')
    .findAll('option')
    .map((option) => option.text())
  expect(options).toEqual(['My website', 'My website / Design'])
  expect(snippet(section)).toBe(agentRulesSnippet({ notebook: 'My website', notebookId: site.id }))

  await section.get('select').setValue(design.id)

  expect(snippet(section)).toContain(`- Notebook of this project: "Design", id \`${design.id}\`.`)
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
  const site = await useNotebooksStore().create({ name: 'My website', parentId: null })
  await eventually(() => expect(useNotebooksStore().all).toHaveLength(1))
  const section = await mountSection()

  await section.get('button[aria-label="Copy: Rule for the agent"]').trigger('click')

  expect(writeText).toHaveBeenCalledWith(agentRulesSnippet({ notebook: 'My website', notebookId: site.id }))
  await vi.waitFor(() => expect(noticeOf('copy')?.text).toBe('Rule copied'))
  expect(section.get('[data-testid="guide-link"]').attributes('href')).toBe('/help#guide-context')
})

test('two notebooks of the same name get different rules, each with its own id', async () => {
  const notebooks = useNotebooksStore()
  const site = await notebooks.create({ name: 'Site', parentId: null })
  const blog = await notebooks.create({ name: 'Blog', parentId: null })
  const siteDesign = await notebooks.create({ name: 'Design', parentId: site.id })
  const blogDesign = await notebooks.create({ name: 'Design', parentId: blog.id })
  await eventually(() => expect(notebooks.all).toHaveLength(4))
  const section = await mountSection()

  await section.get('select').setValue(siteDesign.id)
  const first = snippet(section)
  await section.get('select').setValue(blogDesign.id)

  expect(first).toContain(siteDesign.id)
  expect(snippet(section)).toContain(blogDesign.id)
  expect(snippet(section)).not.toContain(siteDesign.id)
})

test('writes the rule in the interface language, then in the language picked', async () => {
  await useNotebooksStore().create({ name: 'My website', parentId: null })
  await eventually(() => expect(useNotebooksStore().all).toHaveLength(1))
  const section = await mountSection()
  const language = section.findAll('select')[1]
  expect((language?.element as HTMLSelectElement).value).toBe('en')
  expect(snippet(section)).toContain('## Project notes in')

  await language?.setValue('fr')

  expect(snippet(section)).toContain('## Notes du projet dans')
  expect(snippet(section)).toContain('- Carnet de ce projet : "My website"')
})

test('remembers the notebook and the language picked, per account on this device', async () => {
  const notebooks = useNotebooksStore()
  await notebooks.create({ name: 'Alpha', parentId: null })
  const second = await notebooks.create({ name: 'Beta', parentId: null })
  await eventually(() => expect(notebooks.all).toHaveLength(2))
  const first = await mountSection()
  await first.get('select').setValue(second.id)
  await first.findAll('select')[1]?.setValue('fr')
  first.unmount()

  const again = await mountSection()

  expect((again.get('select').element as HTMLSelectElement).value).toBe(second.id)
  expect(snippet(again)).toContain('- Carnet de ce projet : "Beta"')
  expect(localStorage.getItem(`agents.rules.${useLibraryStore().userId}`)).toBe(
    JSON.stringify({ notebookId: second.id, locale: 'fr' })
  )
})

test('keeps the remembered notebook while the notebooks are not loaded yet', async () => {
  const notebooks = useNotebooksStore()
  await notebooks.create({ name: 'Alpha', parentId: null })
  const second = await notebooks.create({ name: 'Beta', parentId: null })
  await eventually(() => expect(notebooks.all).toHaveLength(2))
  const key = `agents.rules.${useLibraryStore().userId}`
  localStorage.setItem(key, JSON.stringify({ notebookId: 'not-loaded-yet', locale: null }))

  const section = await mountSection()

  expect(snippet(section)).toContain('"Alpha"')
  expect(JSON.parse(localStorage.getItem(key) ?? '{}').notebookId).toBe('not-loaded-yet')
  await section.get('select').setValue(second.id)
  expect(JSON.parse(localStorage.getItem(key) ?? '{}').notebookId).toBe(second.id)
})
