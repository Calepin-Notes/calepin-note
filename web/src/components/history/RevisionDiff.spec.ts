import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import RevisionDiff from './RevisionDiff.vue'

function mountDiff(revision: { title: string; body: string }, current: { title: string; body: string }) {
  return mount(RevisionDiff, { props: { revision, current }, global: { plugins: [testI18n()] } })
}

test('marks removed and added lines with a marker and a hidden label', () => {
  const wrapper = mountDiff({ title: 'T', body: 'keep\nold' }, { title: 'T', body: 'keep\nnew' })

  const lines = wrapper.findAll('li')
  expect(lines.map((line) => line.attributes('data-kind'))).toEqual(['same', 'removed', 'added'])
  expect(lines[1]?.text()).toBe('−Removed lineold')
  expect(lines[2]?.text()).toBe('+Added linenew')
  expect(lines[1]?.get('.sr-only').text()).toBe('Removed line')
})

test('says when the revision matches the note', () => {
  const wrapper = mountDiff({ title: 'T', body: 'same' }, { title: 'T', body: 'same' })

  expect(wrapper.text()).toContain('This revision is the same as the current note.')
})

test('shows the title of the revision when it differs', () => {
  const wrapper = mountDiff({ title: 'Old', body: '' }, { title: 'New', body: '' })

  expect(wrapper.get('[data-testid="revision-title"]').text()).toBe('Revision title: Old')
  expect(wrapper.text()).not.toContain('This revision is the same')
})

test('renders no line list for two empty bodies', () => {
  const wrapper = mountDiff({ title: '', body: '' }, { title: '', body: '' })

  expect(wrapper.find('ol').exists()).toBe(false)
})

const numbered = (count: number, from = 0) => Array.from({ length: count }, (_, index) => `l${from + index}`)

test('folds long unchanged runs and opens them on demand', async () => {
  const before = [...numbered(10), 'old', ...numbered(10, 10)].join('\n')
  const after = [...numbered(10), 'new', ...numbered(10, 10)].join('\n')
  const wrapper = mountDiff({ title: 'T', body: before }, { title: 'T', body: after })

  const folds = wrapper.findAll('[data-testid="diff-fold"]')
  expect(folds.map((fold) => fold.text())).toEqual(['Show 7 unchanged lines', 'Show 7 unchanged lines'])
  expect(wrapper.findAll('li[data-kind]')).toHaveLength(8)
  await folds[0]?.trigger('click')

  expect(wrapper.findAll('li[data-kind]')).toHaveLength(15)
  expect(folds[0]?.text()).toBe('Hide 7 unchanged lines')
  expect(folds[0]?.attributes('aria-expanded')).toBe('true')
  expect(wrapper.findAll('li[data-kind]')[0]?.text()).toBe('l0')
})

test('makes the scrollable diff reachable from the keyboard', () => {
  const wrapper = mountDiff({ title: 'T', body: 'a' }, { title: 'T', body: 'b' })

  expect(wrapper.get('ol').attributes('tabindex')).toBe('0')
})
