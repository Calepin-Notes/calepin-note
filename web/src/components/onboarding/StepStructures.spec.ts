import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, mountWithStores } from '@/test/components'
import { startTestLibrary } from '@/test/library'
import { useOnboardingStore } from '@/stores/onboarding'
import StepStructures from './StepStructures.vue'

beforeEach(() => startTestLibrary())
afterEach(cleanUpLibraryTest)

const card = (wrapper: ReturnType<typeof mountWithStores>, id: string) =>
  wrapper.get(`[data-testid="structure-${id}"]`)

test('offers the four structures of the issue, none picked', () => {
  const wrapper = mountWithStores(StepStructures)

  expect(wrapper.findAll('li label').map((label) => label.get('span span').text())).toEqual([
    'Product development',
    'Learning and research',
    'Daily journal',
    'Project with an AI agent',
  ])
  expect(wrapper.findAll('input[type="checkbox"]:checked')).toHaveLength(0)
  expect(wrapper.get('ul').attributes('aria-label')).toBe('Starting structures')
})

test('offers the themes of the template gallery after the structures', async () => {
  const wrapper = mountWithStores(StepStructures)
  const themes = wrapper.get('[data-testid="onboarding-template-themes"]')

  await themes.get('input[type="checkbox"]').setValue(true)

  expect(useOnboardingStore().selectedThemes).toEqual(['work'])
  expect(useOnboardingStore().selected).toEqual([])
})

test('several structures can be picked, and unpicked', async () => {
  const wrapper = mountWithStores(StepStructures)
  const onboarding = useOnboardingStore()

  await card(wrapper, 'journal').get('input[type="checkbox"]').setValue(true)
  await card(wrapper, 'product').get('input[type="checkbox"]').setValue(true)
  expect(onboarding.selected).toEqual(['product', 'journal'])
  await card(wrapper, 'journal').get('input[type="checkbox"]').setValue(false)

  expect(onboarding.selected).toEqual(['product'])
})

test('the journal shows the notebook of the current year', () => {
  const wrapper = mountWithStores(StepStructures)

  expect(card(wrapper, 'journal').get('[data-testid="structure-notebooks"]').text()).toBe(
    `Journal, Journal › ${new Date().getFullYear()}`
  )
})

test('the project structure asks for its notebook name once checked, and shows it', async () => {
  const wrapper = mountWithStores(StepStructures)
  const project = card(wrapper, 'agent-project')
  expect(project.find('input[type="text"]').exists()).toBe(false)
  expect(project.get('[data-testid="structure-notebooks"]').text()).toContain('My website')

  await project.get('input[type="checkbox"]').setValue(true)
  expect(project.get('label[for]').text()).toBe('Notebook name')
  await project.get('input[type="text"]').setValue('Blog')

  expect(useOnboardingStore().projectName).toBe('Blog')
  expect(project.get('[data-testid="structure-notebooks"]').text()).toBe('Blog, Blog › Design, Blog › Pages')
  expect(wrapper.findAll('input[type="text"]')).toHaveLength(1)
})
