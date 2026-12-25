import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import { useExportsStore, type ExportNotice as Notice, type ExportScope } from '@/stores/exports'
import ExportNotice from './ExportNotice.vue'

let pinia: ReturnType<typeof createPinia>

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
})

function mountNotice(notice: Notice | null, scopes: ExportScope[] = ['note']) {
  useExportsStore().notice = notice
  return mount(ExportNotice, { props: { scopes }, global: { plugins: [testI18n(), pinia] } })
}

test('shows nothing without a notice', () => {
  const wrapper = mountNotice(null)
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  expect(wrapper.get('[role="status"]').text()).toBe('')
})

test('announces a success politely', () => {
  const wrapper = mountNotice({ scope: 'note', outcome: 'success', fileName: 'Plan.md' })
  expect(wrapper.get('[role="status"]').attributes('aria-live')).toBe('polite')
  expect(wrapper.get('[role="status"]').text()).toBe('Export complete: Plan.md')
})

test('shows a translated failure, with the technical detail folded away', () => {
  const wrapper = mountNotice({ scope: 'note', outcome: 'failure', detail: 'quota exceeded' })
  const alert = wrapper.get('[role="alert"]')
  expect(alert.text()).toContain('The export failed. Try again.')
  expect(alert.get('details summary').text()).toBe('Technical details')
  expect(alert.get('details').attributes('open')).toBeUndefined()
  expect(alert.get('[data-testid="export-failure-detail"]').text()).toBe('quota exceeded')
})

test('shows no details section when the failure has no detail', () => {
  const wrapper = mountNotice({ scope: 'note', outcome: 'failure' })
  expect(wrapper.find('details').exists()).toBe(false)
})

test('ignores notices of other scopes', () => {
  const wrapper = mountNotice({ scope: 'all', outcome: 'failure' }, ['note', 'notebook'])
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})

test('dismisses a failure', async () => {
  const wrapper = mountNotice({ scope: 'note', outcome: 'failure' })
  await wrapper.get('button').trigger('click')
  expect(useExportsStore().notice).toBeNull()
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})

test('says on screen how many images are not in the archive, until dismissed', async () => {
  const wrapper = mountNotice({ scope: 'all', outcome: 'success', fileName: 'a.zip', missingImages: 2 }, [
    'all',
  ])
  const warning = wrapper.get('[data-testid="export-missing-images"]')
  expect(warning.text()).toContain('2 images are not in the archive')

  await warning.get('button').trigger('click')

  expect(wrapper.find('[data-testid="export-missing-images"]').exists()).toBe(false)
})

test('says nothing about images when none is missing', () => {
  const wrapper = mountNotice({ scope: 'all', outcome: 'success', fileName: 'a.zip', missingImages: 0 }, [
    'all',
  ])
  expect(wrapper.find('[data-testid="export-missing-images"]').exists()).toBe(false)
})
