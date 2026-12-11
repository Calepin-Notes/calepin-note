import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { emptyImportReport } from '@/helpers/import_report'
import { mountWithStores } from '@/test/components'
import { useImportsStore } from '@/stores/imports'
import ImportReport from './ImportReport.vue'

beforeEach(() => setActivePinia(createPinia()))

test('shows nothing without a report', () => {
  const wrapper = mountWithStores(ImportReport)

  expect(wrapper.find('[data-testid="import-report"]').exists()).toBe(false)
})

test('lists what was created and what was left out', async () => {
  useImportsStore().report = {
    ...emptyImportReport([{ path: 'budget.pdf', reason: 'unsupported' }]),
    notebooks: 2,
    notes: 3,
    images: 1,
    imageFailures: [
      { note: 'Work/a.md', name: 'gone.png', reason: 'missing' },
      { note: 'Work/a.md', name: 'big.gif', reason: 'animated_too_large' },
    ],
  }

  const wrapper = mountWithStores(ImportReport)
  await wrapper.vm.$nextTick()

  expect(wrapper.get('[role="status"]').text()).toContain('Import complete')
  expect(wrapper.findAll('li[data-testid^="import-report-"]').map((line) => line.text())).toEqual([
    '3 notes imported',
    '2 notebooks created',
    '1 image imported',
  ])
  expect(wrapper.get('[data-testid="import-report-image-failures"]').text()).toBe('2 images not imported')
  expect(wrapper.text()).toContain('Work/a.md, gone.png: image not found in the chosen files')
  expect(wrapper.text()).toContain('Work/a.md, big.gif: animated GIF too large')
  expect(wrapper.get('[data-testid="import-report-skipped"]').text()).toBe('1 file skipped')
  expect(wrapper.text()).toContain('budget.pdf: unsupported format')
})

test('says when there was nothing to import', async () => {
  useImportsStore().report = emptyImportReport()

  const wrapper = mountWithStores(ImportReport)
  await wrapper.vm.$nextTick()

  expect(wrapper.text()).toContain('No Markdown or HTML file to import.')
  expect(wrapper.find('li').exists()).toBe(false)
})

test('shows a failure with its technical reason and what was kept', async () => {
  useImportsStore().report = { ...emptyImportReport(), notes: 4, failed: 'quota exceeded' }

  const wrapper = mountWithStores(ImportReport)
  await wrapper.vm.$nextTick()

  expect(wrapper.get('[role="alert"]').text()).toContain('The import stopped before the end')
  expect(wrapper.get('[data-testid="import-report-notes"]').text()).toBe('4 notes imported')
  expect(wrapper.get('[data-testid="import-failure-detail"]').text()).toBe('quota exceeded')
})

test('is dismissed by its button', async () => {
  const imports = useImportsStore()
  imports.report = emptyImportReport()
  const wrapper = mountWithStores(ImportReport)
  await wrapper.vm.$nextTick()

  await wrapper.get('button').trigger('click')

  expect(imports.report).toBeNull()
  expect(wrapper.find('[data-testid="import-report"]').exists()).toBe(false)
})

test('lists two skipped files of the same path, from two archives', async () => {
  useImportsStore().report = {
    ...emptyImportReport(),
    skipped: [
      { path: 'budget.pdf', reason: 'unsupported' },
      { path: 'budget.pdf', reason: 'tooLarge' },
    ],
  }

  const wrapper = mountWithStores(ImportReport)
  await wrapper.vm.$nextTick()

  expect(wrapper.findAll('details li').map((item) => item.text())).toEqual([
    'budget.pdf: unsupported format',
    'budget.pdf: file too large',
  ])
})

test('reports a re-attachment of images without a line about notes', async () => {
  useImportsStore().report = {
    ...emptyImportReport([], 'reattach'),
    images: 2,
    imageFailures: [{ note: 'a.md', name: 'x.png', reason: 'note_missing' }],
  }

  const wrapper = mountWithStores(ImportReport)
  await wrapper.vm.$nextTick()

  expect(wrapper.text()).toContain('Re-attachment complete')
  expect(wrapper.findAll('li[data-testid^="import-report-"]').map((line) => line.text())).toEqual([
    '2 images imported',
  ])
  expect(wrapper.text()).toContain('a.md, x.png: note not found in the chosen notebook')
})

test('says when a re-attachment found no image to attach', async () => {
  useImportsStore().report = emptyImportReport([], 'reattach')

  const wrapper = mountWithStores(ImportReport)
  await wrapper.vm.$nextTick()

  expect(wrapper.text()).toContain('No image to re-attach')
  expect(wrapper.find('li').exists()).toBe(false)
})

test('has a label for every reason an image is left out', async () => {
  const reasons = [
    'missing',
    'not_image',
    'unsupported',
    'unreadable',
    'too_large',
    'animated_too_large',
    'quota',
    'storage',
    'note_missing',
  ] as const
  useImportsStore().report = {
    ...emptyImportReport(),
    imageFailures: reasons.map((reason) => ({ note: 'a.md', name: 'x.png', reason })),
  }

  const wrapper = mountWithStores(ImportReport)
  await wrapper.vm.$nextTick()

  expect(wrapper.text()).not.toContain('import.imageReason')
  expect(wrapper.findAll('details li')).toHaveLength(reasons.length)
})
